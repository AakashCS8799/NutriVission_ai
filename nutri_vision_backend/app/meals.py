"""Meal endpoints: predict from photo, calculate, save/list/delete history, dashboard."""
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from flask import Blueprint, current_app, jsonify, request, send_from_directory
from flask_login import current_user, login_required
from PIL import Image, UnidentifiedImageError
from sqlalchemy import func

from .errors import ApiError
from .extensions import db
from .models import Food, Meal
from .nutrition import calculate_nutrition

bp = Blueprint("meals", __name__)
log = logging.getLogger(__name__)

IMAGE_NAME_RE = re.compile(r"^[0-9a-f]{32}\.(jpg|png)$")
FORMAT_TO_EXT = {"JPEG": "jpg", "PNG": "png"}


# ---------- helpers ----------
def _json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("JSON body required")
    return data


def _food_or_404(key):
    food = Food.query.filter_by(key=str(key or "").strip().lower()).first()
    if not food:
        raise ApiError("Unknown dish", 404)
    return food


def _compute(food, data):
    try:
        return calculate_nutrition(food.kcal_100g, food.protein_100g, food.carbs_100g, food.fat_100g,
                                   data.get("serving_g"), data.get("extra_oil_g", 0))
    except ValueError as e:
        raise ApiError(str(e), 400)


def _start_of_today_utc():
    tz = ZoneInfo(current_app.config["APP_TIMEZONE"])
    local_midnight = datetime.now(tz).replace(hour=0, minute=0, second=0, microsecond=0)
    return local_midnight.astimezone(timezone.utc).replace(tzinfo=None)


def _int_arg(name, default, lo, hi):
    try:
        value = int(request.args.get(name, default))
    except ValueError:
        raise ApiError(f"{name} must be an integer")
    return max(lo, min(hi, value))


# ---------- dishes ----------
@bp.get("/foods")
@login_required
def list_foods():
    return jsonify(foods=[f.to_dict() for f in Food.query.order_by(Food.display_name)])


# ---------- photo -> dish ----------
@bp.post("/predict")
@login_required
def predict():
    file = request.files.get("image")
    if file is None or not file.filename:
        raise ApiError("Upload a photo in the 'image' field")

    # Check the bytes are a real JPEG/PNG (a renamed text file is rejected)
    try:
        img = Image.open(file.stream)
        img.verify()
        ext = FORMAT_TO_EXT.get(img.format)
    except (UnidentifiedImageError, OSError, SyntaxError):
        ext = None
    if ext is None:
        raise ApiError("Only valid JPG or PNG images are allowed")
    file.stream.seek(0)

    filename = f"{uuid.uuid4().hex}.{ext}"  # we choose the name, never the user's filename
    path = os.path.join(current_app.config["UPLOAD_FOLDER"], filename)
    file.save(path)

    try:
        raw = current_app.extensions["nutrivision_predictor"].predict(path, top_k=3)
    except Exception:
        log.exception("Prediction failed")
        os.remove(path)
        raise ApiError("Could not analyse this image", 500)

    foods = {f.key: f for f in Food.query.filter(Food.key.in_([r["dish"] for r in raw]))}
    predictions = [
        {"dish": r["dish"], "display_name": foods[r["dish"]].display_name, "confidence": r["confidence"]}
        for r in raw if r["dish"] in foods
    ]
    threshold = current_app.config["CONFIDENCE_THRESHOLD"]
    low = not predictions or predictions[0]["confidence"] < threshold
    return jsonify(image=filename, predictions=predictions, low_confidence=low, threshold=threshold)


# ---------- dish + grams + oil -> nutrition ----------
@bp.post("/calculate")
@login_required
def calculate():
    data = _json()
    food = _food_or_404(data.get("dish"))
    result = _compute(food, data)
    return jsonify(dish=food.key, display_name=food.display_name, **result)


# ---------- history ----------
@bp.post("/meals")
@login_required
def save_meal():
    data = _json()
    food = _food_or_404(data.get("dish"))
    result = _compute(food, data)  # recalculated on the server, the client cannot send its own calories

    image = data.get("image")
    if image is not None:
        if not isinstance(image, str) or not IMAGE_NAME_RE.match(image) \
                or not os.path.exists(os.path.join(current_app.config["UPLOAD_FOLDER"], image)):
            raise ApiError("Unknown image")

    confidence = data.get("confidence")
    if confidence is not None and (isinstance(confidence, bool) or not isinstance(confidence, (int, float))
                                   or not 0 <= confidence <= 1):
        raise ApiError("confidence must be between 0 and 1")

    meal = Meal(user_id=current_user.id, food_id=food.id,
                predicted_dish=str(data["predicted_dish"])[:80] if data.get("predicted_dish") else None,
                confidence=confidence, serving_g=result["serving_g"], extra_oil_g=result["extra_oil_g"],
                calories=result["calories"], protein=result["protein_g"], carbs=result["carbs_g"],
                fat=result["fat_g"], image_path=image)
    db.session.add(meal)
    db.session.commit()
    return jsonify(meal=meal.to_dict()), 201


@bp.get("/meals")
@login_required
def list_meals():
    page = _int_arg("page", 1, 1, 10_000)
    per_page = _int_arg("per_page", 10, 1, 50)
    q = Meal.query.filter_by(user_id=current_user.id).order_by(Meal.created_at.desc(), Meal.id.desc())
    p = q.paginate(page=page, per_page=per_page, error_out=False)
    return jsonify(meals=[m.to_dict() for m in p.items], page=p.page, pages=p.pages, total=p.total)


@bp.delete("/meals/<int:meal_id>")
@login_required
def delete_meal(meal_id):
    meal = db.session.get(Meal, meal_id)
    if meal is None or meal.user_id != current_user.id:
        raise ApiError("Meal not found", 404)
    if meal.image_path:
        try:
            os.remove(os.path.join(current_app.config["UPLOAD_FOLDER"], meal.image_path))
        except FileNotFoundError:
            pass
    db.session.delete(meal)
    db.session.commit()
    return "", 204


@bp.get("/images/<filename>")
@login_required
def get_image(filename):
    owned = IMAGE_NAME_RE.match(filename) and Meal.query.filter_by(
        image_path=filename, user_id=current_user.id).first()
    if not owned:
        raise ApiError("Image not found", 404)
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], filename)


# ---------- dashboard ----------
@bp.get("/dashboard")
@login_required
def dashboard():
    count, cal, pro, carb, fat = db.session.query(
        func.count(Meal.id), func.coalesce(func.sum(Meal.calories), 0), func.coalesce(func.sum(Meal.protein), 0),
        func.coalesce(func.sum(Meal.carbs), 0), func.coalesce(func.sum(Meal.fat), 0),
    ).filter(Meal.user_id == current_user.id, Meal.created_at >= _start_of_today_utc()).one()
    recent = Meal.query.filter_by(user_id=current_user.id).order_by(Meal.created_at.desc(), Meal.id.desc()).limit(3)
    return jsonify(
        name=current_user.name,
        today={"meals": count, "calories": round(cal, 1), "protein_g": round(pro, 1),
               "carbs_g": round(carb, 1), "fat_g": round(fat, 1)},
        recent_meals=[m.to_dict() for m in recent],
    )
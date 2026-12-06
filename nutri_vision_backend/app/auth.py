from flask import Blueprint, jsonify, request
from flask_login import current_user, login_required, login_user, logout_user

from . import db
from .models import User

bp = Blueprint("auth", __name__)


def _apply_goals(user: User, data: dict):
    """Apply user-supplied daily calorie and macronutrient targets with safe bounds."""
    if data.get("calorie_goal") not in (None, ""):
        cal = max(800.0, min(6000.0, float(data["calorie_goal"])))
        user.calorie_goal = round(cal, 1)
        # Auto-scale default carbs & fat proportionally if not explicitly passed
        if data.get("carbs_goal") in (None, ""):
            user.carbs_goal = round((cal * 0.50) / 4.0, 1)
        if data.get("fat_goal") in (None, ""):
            user.fat_goal = round((cal * 0.25) / 9.0, 1)

    if data.get("protein_goal") not in (None, ""):
        user.protein_goal = round(max(20.0, min(400.0, float(data["protein_goal"]))), 1)

    if data.get("carbs_goal") not in (None, ""):
        user.carbs_goal = round(max(20.0, min(800.0, float(data["carbs_goal"]))), 1)

    if data.get("fat_goal") not in (None, ""):
        user.fat_goal = round(max(15.0, min(250.0, float(data["fat_goal"]))), 1)


@bp.post("/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not name or not email or not password:
        return jsonify(error="Name, email, and password are required."), 400
    if len(password) < 6:
        return jsonify(error="Password must be at least 6 characters."), 400
    if User.query.filter_by(email=email).first():
        return jsonify(error="An account with this email already exists."), 409

    user = User(name=name, email=email)
    user.set_password(password)
    try:
        _apply_goals(user, data)
    except (TypeError, ValueError):
        return jsonify(error="Invalid calorie or protein goal values."), 400

    db.session.add(user)
    db.session.commit()
    login_user(user, remember=True)
    return jsonify(user=user.to_dict()), 201


@bp.post("/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify(error="Invalid email or password."), 401

    try:
        _apply_goals(user, data)
    except (TypeError, ValueError):
        return jsonify(error="Invalid calorie or protein goal values."), 400

    db.session.commit()
    login_user(user, remember=True)
    return jsonify(user=user.to_dict())


@bp.post("/auth/logout")
@login_required
def logout():
    logout_user()
    return jsonify(ok=True)


@bp.get("/auth/me")
def me():
    if not current_user.is_authenticated:
        return jsonify(user=None), 200
    return jsonify(user=current_user.to_dict())


@bp.put("/auth/goals")
@login_required
def update_goals():
    data = request.get_json(silent=True) or {}
    try:
        _apply_goals(current_user, data)
    except (TypeError, ValueError):
        return jsonify(error="Invalid goal values."), 400
    db.session.commit()
    return jsonify(user=current_user.to_dict())
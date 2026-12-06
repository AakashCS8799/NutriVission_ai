from datetime import datetime, timezone
from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    __tablename__ = "user"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    calorie_goal = db.Column(db.Float, nullable=False, default=2000.0)
    protein_goal = db.Column(db.Float, nullable=False, default=100.0)
    carbs_goal = db.Column(db.Float, nullable=False, default=250.0)
    fat_goal = db.Column(db.Float, nullable=False, default=65.0)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    meals = db.relationship("Meal", backref="user", lazy=True, cascade="all, delete-orphan")

    def set_password(self, raw_password: str):
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "calorie_goal": round(self.calorie_goal or 2000.0, 1),
            "protein_goal": round(self.protein_goal or 100.0, 1),
            "carbs_goal": round(self.carbs_goal or 250.0, 1),
            "fat_goal": round(self.fat_goal or 65.0, 1),
        }


class Food(db.Model):
    __tablename__ = "food"

    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(120), unique=True, nullable=False, index=True)
    display_name = db.Column(db.String(160), nullable=False)
    kcal_100g = db.Column(db.Float, nullable=False, default=0.0)
    protein_100g = db.Column(db.Float, nullable=False, default=0.0)
    carbs_100g = db.Column(db.Float, nullable=False, default=0.0)
    fat_100g = db.Column(db.Float, nullable=False, default=0.0)
    default_portion_g = db.Column(db.Float, nullable=False, default=150.0)

    def to_dict(self):
        return {
            "id": self.id,
            "key": self.key,
            "display_name": self.display_name,
            "kcal_100g": self.kcal_100g,
            "protein_100g": self.protein_100g,
            "carbs_100g": self.carbs_100g,
            "fat_100g": self.fat_100g,
            "default_portion_g": self.default_portion_g,
        }


class Meal(db.Model):
    __tablename__ = "meal"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    food_id = db.Column(db.Integer, db.ForeignKey("food.id"), nullable=True)
    predicted_dish = db.Column(db.String(160), nullable=True)
    confidence = db.Column(db.Float, nullable=True)
    serving_g = db.Column(db.Float, nullable=False, default=150.0)
    extra_oil_g = db.Column(db.Float, nullable=False, default=0.0)
    calories = db.Column(db.Float, nullable=False, default=0.0)
    protein = db.Column(db.Float, nullable=False, default=0.0)
    carbs = db.Column(db.Float, nullable=False, default=0.0)
    fat = db.Column(db.Float, nullable=False, default=0.0)
    image_path = db.Column(db.String(255), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, index=True)

    food = db.relationship("Food")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "food_id": self.food_id,
            "dish": self.food.key if self.food else self.predicted_dish,
            "display_name": self.food.display_name if self.food else (self.predicted_dish or "Unknown"),
            "predicted_dish": self.predicted_dish,
            "confidence": self.confidence,
            "serving_g": self.serving_g,
            "extra_oil_g": self.extra_oil_g,
            "calories": round(self.calories, 1),
            "protein_g": round(self.protein, 1),
            "carbs_g": round(self.carbs, 1),
            "fat_g": round(self.fat, 1),
            "image_path": self.image_path,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
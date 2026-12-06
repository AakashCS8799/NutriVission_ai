"""Configuration. Values come from the .env file so secrets are not in the code."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _bool(name, default):
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes")


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-only-change-me")
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL") or f"sqlite:///{BASE_DIR / 'nutrivision.db'}"
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    UPLOAD_FOLDER = str(BASE_DIR / "uploads")
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024  # 5 MB

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"

    CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

    USE_STUB_MODEL = _bool("USE_STUB_MODEL", True)
    MODEL_PATH = str(BASE_DIR / os.environ.get("MODEL_PATH", "app/ml/nutrivision_mobilenetv3.keras"))
    CLASS_NAMES_PATH = str(BASE_DIR / os.environ.get("CLASS_NAMES_PATH", "app/ml/class_names.json"))
    CONFIDENCE_THRESHOLD = float(os.environ.get("CONFIDENCE_THRESHOLD", "0.5"))

    APP_TIMEZONE = os.environ.get("APP_TIMEZONE", "Asia/Kolkata")
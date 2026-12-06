import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS

from .extensions import db, login_manager

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def create_app():
    app = Flask(__name__, instance_relative_config=True)

    os.makedirs(app.instance_path, exist_ok=True)
    db_file = (Path(app.instance_path) / "nutrivision.db").as_posix()
    default_db = f"sqlite:///{db_file}"

    app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "").strip() or "nutrivision-dev-secret-key"
    app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("DATABASE_URL", "").strip() or default_db
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["UPLOAD_FOLDER"] = os.environ.get("UPLOAD_FOLDER", "").strip() or str(Path(app.instance_path) / "uploads")
    app.config["MODEL_PATH"] = os.environ.get("MODEL_PATH", "").strip() or str(Path(__file__).resolve().parent / "ml" / "nutrivision_mobilenetv3.keras")
    app.config["CLASS_NAMES_PATH"] = os.environ.get("CLASS_NAMES_PATH", "").strip() or str(Path(__file__).resolve().parent / "ml" / "class_names.json")
    app.config["USE_STUB_MODEL"] = os.environ.get("USE_STUB_MODEL", "false").strip().lower() in ("1", "true", "yes")
    app.config["CONFIDENCE_THRESHOLD"] = float(os.environ.get("CONFIDENCE_THRESHOLD", "0.45"))
    app.config["APP_TIMEZONE"] = os.environ.get("APP_TIMEZONE", "Asia/Kolkata")

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    CORS(
        app,
        supports_credentials=True,
        origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ],
    )

    db.init_app(app)
    login_manager.init_app(app)

    from .models import User

    @login_manager.user_loader
    def load_user(user_id):
        return db.session.get(User, int(user_id))

    @login_manager.unauthorized_handler
    def unauthorized():
        return jsonify(error="Authentication required."), 401

    from .ml.predictor import build_predictor
    app.extensions["nutrivision_predictor"] = build_predictor(app)

    from .auth import bp as auth_bp
    from .meals import bp as meals_bp

    app.register_blueprint(auth_bp, url_prefix="/api")
    app.register_blueprint(meals_bp, url_prefix="/api")

    with app.app_context():
        db.create_all()
        from .seed import seed_foods
        seed_foods()

    return app
import json
from pathlib import Path

from .extensions import db
from .models import Food

DATA_FILE = Path(__file__).resolve().parent / "data" / "nutrition_database.json"


def seed_foods():
    if not DATA_FILE.exists():
        print(f"[SEED WARNING] Missing {DATA_FILE}", flush=True)
        return

    with open(DATA_FILE, encoding="utf-8") as f:
        data = json.load(f)

    count = 0
    for key, item in data.items():
        food = Food.query.filter_by(key=key).first()
        if not food:
            food = Food(key=key)
            db.session.add(food)

        food.display_name = item.get("display_name", key.replace("_", " ").title())
        food.kcal_100g = float(item.get("calories_per_100g", item.get("kcal_100g", 0)))
        food.protein_100g = float(item.get("protein_per_100g", item.get("protein_100g", 0)))
        food.carbs_100g = float(item.get("carbs_per_100g", item.get("carbs_100g", 0)))
        food.fat_100g = float(item.get("fat_per_100g", item.get("fat_100g", 0)))
        food.default_portion_g = float(item.get("default_portion_g", 150))
        count += 1

    db.session.commit()
    print(f"[SEED] Synced {count} IFCT-2017 dishes into SQLite.", flush=True)
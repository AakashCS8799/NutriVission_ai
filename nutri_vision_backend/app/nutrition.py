"""Nutrition engine: the formulas from slide 5.

    Calories = (kcal per 100 g x grams / 100) + (extra oil g x 9)
    Fat      = (fat per 100 g x grams / 100) + extra oil g
"""
import math

OIL_KCAL_PER_G = 9
MAX_SERVING_G = 2000
MAX_OIL_G = 200


def _to_float(value, name):
    if value is None or isinstance(value, bool):
        raise ValueError(f"{name} must be a number")
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{name} must be a number")
    if not math.isfinite(number):
        raise ValueError(f"{name} must be a finite number")
    return number


def validate_inputs(serving_g, extra_oil_g):
    serving = _to_float(serving_g, "serving_g")
    oil = _to_float(extra_oil_g, "extra_oil_g")
    if not 0 < serving <= MAX_SERVING_G:
        raise ValueError(f"serving_g must be greater than 0 and at most {MAX_SERVING_G}")
    if not 0 <= oil <= MAX_OIL_G:
        raise ValueError(f"extra_oil_g must be between 0 and {MAX_OIL_G}")
    return serving, oil


def calculate_nutrition(kcal_100g, protein_100g, carbs_100g, fat_100g, serving_g, extra_oil_g=0):
    serving, oil = validate_inputs(serving_g, extra_oil_g)
    scale = serving / 100.0

    base_calories = kcal_100g * scale
    oil_calories = oil * OIL_KCAL_PER_G
    base_fat = fat_100g * scale

    return {
        "serving_g": serving,
        "extra_oil_g": oil,
        "calories": round(base_calories + oil_calories, 1),
        "protein_g": round(protein_100g * scale, 1),
        "carbs_g": round(carbs_100g * scale, 1),
        "fat_g": round(base_fat + oil, 1),
        "breakdown": {
            "base_calories": round(base_calories, 1),
            "oil_calories": round(oil_calories, 1),
            "base_fat_g": round(base_fat, 1),
            "oil_fat_g": round(oil, 1),
        },
    }
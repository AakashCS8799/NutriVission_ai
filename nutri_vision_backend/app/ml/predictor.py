"""Bridge between Flask and the trained model.

StubPredictor  - fixed fake answers, used until the real model is ready.
KerasPredictor - loads the real .keras model once at server start.
Both have the same predict() method, so the rest of the code does not care which is used.
"""
import json
import logging
import os

log = logging.getLogger(__name__)


class StubPredictor:
    name = "stub"

    def predict(self, image_path, top_k=3):
        fake = [("dal_tadka", 0.92), ("rajma", 0.05), ("chicken_curry", 0.03)]
        return [{"dish": d, "confidence": c} for d, c in fake[:top_k]]


class KerasPredictor:
    name = "keras"

    def __init__(self, model_path, class_names_path, size=(224, 224)):
        import tensorflow as tf  # only imported when the real model is used

        self.model = tf.keras.models.load_model(model_path, compile=False)
        with open(class_names_path, encoding="utf-8") as f:
            self.class_names = json.load(f)  # same order as the model's outputs
        self.size = size
        self.has_rescaling = any("rescaling" in layer.name.lower() for layer in self.model.layers)

    def _preprocess(self, image_path):
        import numpy as np
        import tensorflow as tf
        from PIL import Image, ImageOps

        img = ImageOps.exif_transpose(Image.open(image_path)).convert("RGB").resize(self.size, Image.BILINEAR)
        arr = np.asarray(img, dtype="float32")
        if not self.has_rescaling:
            arr = tf.keras.applications.mobilenet_v3.preprocess_input(arr)
        return arr[None, ...]

    def predict(self, image_path, top_k=3):
        import numpy as np
        import tensorflow as tf

        probs = self.model.predict(self._preprocess(image_path), verbose=0)[0]
        if probs.min() < 0 or not np.isclose(probs.sum(), 1.0, atol=1e-2):
            probs = tf.nn.softmax(probs).numpy()
        best = probs.argsort()[::-1][:top_k]
        return [{"dish": self.class_names[i], "confidence": round(float(probs[i]), 3)} for i in best]


def build_predictor(app):
    cfg = app.config
    if cfg["USE_STUB_MODEL"]:
        log.warning("Using STUB predictor (fake results).")
        return StubPredictor()
    if not (os.path.exists(cfg["MODEL_PATH"]) and os.path.exists(cfg["CLASS_NAMES_PATH"])):
        raise RuntimeError("Model files not found:\n  %s\n  %s" % (cfg["MODEL_PATH"], cfg["CLASS_NAMES_PATH"]))
    return KerasPredictor(cfg["MODEL_PATH"], cfg["CLASS_NAMES_PATH"])
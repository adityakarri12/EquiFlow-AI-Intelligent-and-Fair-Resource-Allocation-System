import os
import pickle
from threading import Lock
from typing import Any, Dict, Tuple

import pandas as pd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
MODEL_DIR = os.path.join(BASE_DIR, "models")

MODEL_FILES = {
    "rf": os.path.join(MODEL_DIR, "rf_model.pkl"),
    "feature_importance": os.path.join(MODEL_DIR, "feature_importance.pkl"),
    "dataset": os.path.join(MODEL_DIR, "simulated_data.csv"),
    "domain": os.path.join(MODEL_DIR, "active_domain.txt"),
}

_CACHE_LOCK = Lock()
_MODEL_CACHE: Dict[str, Any] = {
    "signature": None,
    "bundle": None,
}


def _file_signature() -> Tuple[float, float, float, float]:
    def _mtime(path: str) -> float:
        try:
            return os.path.getmtime(path)
        except OSError:
            return -1.0

    return (
        _mtime(MODEL_FILES["rf"]),
        _mtime(MODEL_FILES["feature_importance"]),
        _mtime(MODEL_FILES["dataset"]),
        _mtime(MODEL_FILES["domain"]),
    )


def _load_bundle_from_disk() -> Dict[str, Any]:
    with open(MODEL_FILES["rf"], "rb") as f:
        rf = pickle.load(f)

    with open(MODEL_FILES["feature_importance"], "rb") as f:
        feature_importance = pickle.load(f)

    df = pd.read_csv(MODEL_FILES["dataset"])

    domain = "DISASTER"
    try:
        with open(MODEL_FILES["domain"], "r", encoding="utf-8") as f:
            domain = (f.read().strip() or "DISASTER")
    except OSError:
        pass

    return {
        "rf": rf,
        "feature_importance": feature_importance,
        "dataframe": df,
        "domain": domain,
    }


def get_model_bundle() -> Dict[str, Any]:
    signature = _file_signature()

    with _CACHE_LOCK:
        if _MODEL_CACHE["signature"] == signature and _MODEL_CACHE["bundle"] is not None:
            return _MODEL_CACHE["bundle"]

        bundle = _load_bundle_from_disk()
        _MODEL_CACHE["signature"] = signature
        _MODEL_CACHE["bundle"] = bundle
        return bundle


def invalidate_model_cache() -> None:
    with _CACHE_LOCK:
        _MODEL_CACHE["signature"] = None
        _MODEL_CACHE["bundle"] = None

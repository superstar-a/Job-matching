"""Reproducible training script for Job-Matching v2 (run locally or on Google Colab).

Produces two artifacts ready for `ai-service/models/`:
  1. `matcher.joblib` — Scikit-learn GradientBoostingRegressor predicting Match Score (0..100)
  2. `model_metadata.json` — Model version, training date, and evaluation metrics (MAE, R2)
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split


def generate_synthetic_dataset(
    n_samples: int = 1200, seed: int = 42
) -> tuple[np.ndarray, np.ndarray]:
    """Generates labeled (req_ratio, pref_ratio, tfidf_sim, exp_ratio) -> match_score pairs.

    Replace this loader with your real labeled CSV dataset from TopCV/ITviec when training on Colab!
    """
    rng = np.random.default_rng(seed)
    req_ratio = rng.uniform(0.0, 1.0, size=n_samples)
    pref_ratio = rng.uniform(0.0, 1.0, size=n_samples)
    tfidf_sim = np.clip(0.55 * req_ratio + rng.normal(0.15, 0.15, size=n_samples), 0.0, 1.0)
    exp_ratio = rng.uniform(0.2, 1.0, size=n_samples)

    # Realistic non-linear ground-truth scoring with slight human-review noise
    raw_score = (
        52.0 * req_ratio
        + 24.0 * tfidf_sim
        + 12.0 * pref_ratio
        + 12.0 * exp_ratio
        + 6.0 * (req_ratio * exp_ratio)
        + rng.normal(0.0, 2.5, size=n_samples)
    )
    y = np.clip(raw_score, 5.0, 99.0)
    x = np.column_stack([req_ratio, pref_ratio, tfidf_sim, exp_ratio])
    return x, y


def train_and_export(
    output_dir: Path, model_version: str = "colab-gbr-v1.0.0"
) -> dict[str, object]:
    output_dir.mkdir(parents=True, exist_ok=True)
    x, y = generate_synthetic_dataset()
    x_train, x_test, y_train, y_test = train_test_split(x, y, test_size=0.2, random_state=42)

    model = GradientBoostingRegressor(
        n_estimators=120,
        learning_rate=0.08,
        max_depth=4,
        random_state=42,
    )
    model.fit(x_train, y_train)
    preds = model.predict(x_test)

    mae = round(float(mean_absolute_error(y_test, preds)), 3)
    r2 = round(float(r2_score(y_test, preds)), 4)

    artifact_path = output_dir / "matcher.joblib"
    joblib.dump(model, artifact_path)

    metadata: dict[str, object] = {
        "model_name": "job-matcher",
        "model_version": model_version,
        "trained_at": datetime.now(UTC).isoformat(),
        "framework": "scikit-learn-gbr",
        "features": [
            "required_skill_coverage",
            "preferred_skill_coverage",
            "tfidf_cosine_similarity",
            "experience_fit_ratio",
        ],
        "metrics": {
            "mae": mae,
            "r2_score": r2,
            "train_samples": int(len(x_train)),
            "test_samples": int(len(x_test)),
        },
    }
    (output_dir / "model_metadata.json").write_text(
        json.dumps(metadata, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"Exported {artifact_path} (MAE={mae}, R2={r2})")
    return metadata


if __name__ == "__main__":
    models_dir = Path(__file__).resolve().parents[1] / "models"
    train_and_export(models_dir)

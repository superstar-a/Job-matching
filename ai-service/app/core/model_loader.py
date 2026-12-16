import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib


@dataclass
class LoadedModelState:
    model_name: str
    model_version: str
    mode: str  # "artifact" when Colab joblib model is loaded, else "baseline"
    metadata: dict[str, Any]
    artifact: Any = None


class ModelRegistry:
    """Loads ML model metadata and optional Colab-trained .joblib artifact once at startup."""

    def __init__(self, models_dir: Path) -> None:
        self.models_dir = models_dir
        self.state: LoadedModelState = LoadedModelState(
            model_name="job-matcher",
            model_version="baseline-v2.0",
            mode="baseline",
            metadata={},
        )

    def load(self) -> LoadedModelState:
        metadata_path = self.models_dir / "model_metadata.json"
        artifact_path = self.models_dir / "matcher.joblib"

        metadata: dict[str, Any] = {}
        if metadata_path.exists():
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))

        artifact: Any = None
        mode = "baseline"
        if artifact_path.exists():
            artifact = joblib.load(artifact_path)
            mode = "artifact"

        self.state = LoadedModelState(
            model_name=str(metadata.get("model_name", "job-matcher")),
            model_version=str(metadata.get("model_version", "baseline-v2.0")),
            mode=mode,
            metadata=metadata,
            artifact=artifact,
        )
        return self.state

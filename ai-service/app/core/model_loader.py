import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass
class LoadedModelState:
    model_name: str
    model_version: str
    mode: str  # "artifact" when Colab joblib/onnx is present, else "baseline"
    metadata: dict[str, Any]
    artifact: Any = None


class ModelRegistry:
    """Loads ML model metadata and optional weights once during FastAPI lifespan startup."""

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
        metadata: dict[str, Any] = {}
        if metadata_path.exists():
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))

        self.state = LoadedModelState(
            model_name=str(metadata.get("model_name", "job-matcher")),
            model_version=str(metadata.get("model_version", "baseline-v2.0")),
            mode="baseline",
            metadata=metadata,
            artifact=None,
        )
        return self.state

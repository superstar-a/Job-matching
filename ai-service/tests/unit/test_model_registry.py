from pathlib import Path

from app.core.config import Settings
from app.core.model_loader import ModelRegistry


def test_settings_defaults() -> None:
    settings = Settings()
    assert settings.app_name == "job-matching-ai-service"
    assert settings.app_version == "2.0.0"
    assert settings.port == 8000


def test_model_registry_loads_metadata(tmp_path: Path) -> None:
    meta_file = tmp_path / "model_metadata.json"
    meta_file.write_text(
        '{"model_name": "colab-matcher", "model_version": "v1.2.3"}',
        encoding="utf-8",
    )
    registry = ModelRegistry(tmp_path)
    state = registry.load()

    assert state.model_name == "colab-matcher"
    assert state.model_version == "v1.2.3"
    assert state.mode == "baseline"


def test_model_registry_handles_missing_metadata(tmp_path: Path) -> None:
    registry = ModelRegistry(tmp_path)
    state = registry.load()

    assert state.model_name == "job-matcher"
    assert state.model_version == "baseline-v2.0"

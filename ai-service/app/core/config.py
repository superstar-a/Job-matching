from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed application settings loaded from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "job-matching-ai-service"
    app_version: str = "2.0.0"
    environment: str = "development"
    port: int = 8000
    internal_api_key: str = "dev-internal-api-key"
    models_dir: Path = Path(__file__).resolve().parents[2] / "models"


@lru_cache
def get_settings() -> Settings:
    return Settings()

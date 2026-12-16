"""Application configuration for DB Time Machine."""

from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_PATH = BASE_DIR / "db_time_machine.db"


class Settings(BaseSettings):
    """Runtime settings loaded from environment or .env file."""

    app_name: str = "DB Time Machine"
    app_subtitle: str = "Database Versioning, Auditing & Recovery Platform"
    database_url: str = f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"
    environment_mode: str = "DEMO DATABASE"
    jwt_secret_key: str = "db-time-machine-demo-dev-secret-change-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 720
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def is_sqlite_demo(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def effective_environment_label(self) -> str:
        if self.is_sqlite_demo:
            return "DEMO DATABASE"
        return "CONNECTED DATABASE"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

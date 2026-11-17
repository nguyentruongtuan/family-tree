from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "family_tree"

    firebase_project_id: str | None = None
    firebase_credentials_file: str | None = None

    upload_dir: str = "./uploads"
    max_upload_bytes: int = 5 * 1024 * 1024

    frontend_url: str = "http://localhost:5173"

    auth_dev_mode: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()

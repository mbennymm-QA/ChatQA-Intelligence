from functools import lru_cache
import secrets
import warnings

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./chatqa.db"
    jwt_secret_key: str | None = None
    access_token_expire_minutes: int = 60
    frontend_origin: str = "http://localhost:5173"
    app_env: str = "development"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    def signing_key(self) -> str:
        if self.jwt_secret_key:
            return self.jwt_secret_key
        if self.app_env.lower() == "production":
            raise RuntimeError("JWT_SECRET_KEY must be configured in production")
        warnings.warn("JWT_SECRET_KEY is unset; using a temporary development-only key.", stacklevel=2)
        return _development_key


_development_key = secrets.token_urlsafe(48)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

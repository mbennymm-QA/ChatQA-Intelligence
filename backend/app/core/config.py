from functools import lru_cache
from pathlib import Path
import secrets
import warnings
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    database_url: str = "sqlite:///./chatqa.db"
    jwt_secret_key: str | None = None
    access_token_expire_minutes: int = 60
    frontend_origin: str = "http://localhost:5173"
    app_env: str = "development"
    llm_provider: Literal["mock", "ollama", "openai_compatible"] = "ollama"
    llm_api_key: SecretStr | None = None
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    llm_temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    llm_timeout_seconds: float = Field(default=30.0, gt=0.0, le=120.0)
    llm_max_retries: int = Field(default=2, ge=0, le=5)
    llm_max_completion_tokens: int = Field(default=1024, ge=1, le=65_536)
    llm_max_context_messages: int = Field(default=20, ge=1, le=100)
    llm_max_context_characters: int = Field(default=24_000, ge=1_000, le=200_000)

    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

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

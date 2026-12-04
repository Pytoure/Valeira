"""App settings loaded from environment / .env file."""

from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# Walk up to find .env at repo root (local dev). In the container the file is
# installed at /app/pipeline/config.py — fewer parents available, so fall back
# to a non-existent path and read everything from the process environment.
try:
    _env_path = Path(__file__).resolve().parents[3] / ".env"
except IndexError:
    _env_path = Path("/nonexistent/.env")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_env_path) if _env_path.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Hosted model config
    llm_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("LLM_API_KEY", "MODEL_API_KEY", "OPENROUTER_API_KEY", "NVIDIA_API_KEY"),
    )
    llm_base_url: str = Field(
        default="https://openrouter.ai/api/v1",
        validation_alias=AliasChoices("LLM_BASE_URL", "MODEL_BASE_URL", "OPENROUTER_BASE_URL"),
    )
    llm_model: str = Field(
        default="qwen/qwen2.5-coder-32b-instruct",
        validation_alias=AliasChoices("LLM_MODEL", "MODEL_NAME", "NVIDIA_MODEL"),
    )
    llm_model_plan: str = Field(
        default="moonshotai/kimi-k2.5",
        validation_alias=AliasChoices("LLM_MODEL_PLAN", "MODEL_NAME_PLAN", "NVIDIA_MODEL_PLAN"),
    )
    llm_model_guardrails: str = Field(
        default="",
        validation_alias=AliasChoices("LLM_MODEL_GUARDRAILS", "MODEL_NAME_GUARDRAILS"),
    )

    # Bright Data
    brightdata_api_token: str = ""
    brightdata_serp_zone: str = "serp"
    brightdata_unlocker_zone: str = "unblocker"

    # Database
    database_url: str = ""

    @property
    def async_database_url(self) -> str:
        """Convert postgres:// to postgresql+asyncpg:// for SQLAlchemy."""
        url = self.database_url
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+asyncpg://", 1)
        elif url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
        # Neon requires ssl; asyncpg uses ssl= not sslmode=
        url = url.replace("sslmode=require", "ssl=require")
        # Strip params asyncpg doesn't support
        url = url.replace("&channel_binding=require", "").replace("?channel_binding=require&", "?").replace("?channel_binding=require", "")
        return url


settings = Settings()

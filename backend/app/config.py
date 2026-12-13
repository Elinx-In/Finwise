from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://finwise:finwise@localhost:5432/finwise"
    # The Android app runs at https://localhost inside its WebView; the Vite dev server at :5173.
    cors_origins: str = "https://localhost,capacitor://localhost,http://localhost,http://localhost:5173,http://localhost:3000"
    receipts_dir: Path = Path("data/receipts")
    max_receipt_bytes: int = 2_000_000
    sync_page_size: int = 500

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

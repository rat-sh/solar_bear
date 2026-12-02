import hashlib
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the Solar Bear Code Intelligence Engine."""

    model_config = SettingsConfigDict(
        env_prefix="",
        env_file=".env",
        extra="ignore",
    )

    solar_bear_env: str = "development"
    database_url: str = "sqlite:///./solar_bear_engine.db"
    valkey_url: str = ""
    api_token_hashes: str = ""
    dev_api_token: str = "dev-solar-bear-token"
    log_level: str = "INFO"

    def configured_token_hashes(self) -> list[str]:
        hashes = [
            item.strip().lower()
            for item in self.api_token_hashes.split(",")
            if item.strip()
        ]
        if self.solar_bear_env != "production" and self.dev_api_token:
            hashes.append(hashlib.sha256(self.dev_api_token.encode("utf-8")).hexdigest())
        return list(dict.fromkeys(hashes))


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()

"""Application configuration."""

import os
from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "mikrotik-monitor-dev-key-change-me")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    # Default MikroTik API port
    DEFAULT_API_PORT = 8728
    # Connection timeout (seconds)
    CONNECTION_TIMEOUT = 8

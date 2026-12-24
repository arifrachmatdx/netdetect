"""Shared route helpers."""

from __future__ import annotations

from functools import wraps
from typing import Callable

from flask import jsonify, redirect, session, url_for

from app.config import Config
from app.mikrotik.client import MikroTikClient, mikrotik_session


def get_credentials() -> dict | None:
    return session.get("mikrotik")


def save_credentials(host: str, port: int, username: str, password: str, meta: dict | None = None) -> None:
    data = {
        "host": host,
        "port": int(port),
        "username": username,
        "password": password,
    }
    if meta:
        data.update(meta)
    session["mikrotik"] = data
    session["ready"] = True


def clear_credentials() -> None:
    session.pop("mikrotik", None)
    session.pop("ready", None)
    session.pop("diagnostics", None)


def require_connection(view: Callable):
    """Redirect to setup if MikroTik credentials are missing."""

    @wraps(view)
    def wrapped(*args, **kwargs):
        if not session.get("mikrotik") or not session.get("ready"):
            return redirect(url_for("setup.index"))
        return view(*args, **kwargs)

    return wrapped


def require_connection_api(view: Callable):
    """JSON 401 if not connected (for API endpoints)."""

    @wraps(view)
    def wrapped(*args, **kwargs):
        if not session.get("mikrotik") or not session.get("ready"):
            return jsonify({"ok": False, "error": "Not connected. Complete setup first."}), 401
        return view(*args, **kwargs)

    return wrapped


def client_from_session() -> MikroTikClient:
    creds = get_credentials()
    if not creds:
        raise RuntimeError("No MikroTik credentials in session")
    return MikroTikClient(
        host=creds["host"],
        username=creds["username"],
        password=creds["password"],
        port=int(creds.get("port", Config.DEFAULT_API_PORT)),
        timeout=Config.CONNECTION_TIMEOUT,
    )


def open_session():
    creds = get_credentials()
    if not creds:
        raise RuntimeError("No MikroTik credentials in session")
    return mikrotik_session(
        host=creds["host"],
        username=creds["username"],
        password=creds["password"],
        port=int(creds.get("port", Config.DEFAULT_API_PORT)),
        timeout=Config.CONNECTION_TIMEOUT,
    )

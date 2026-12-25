"""Low-level RouterOS API client wrapper."""

from __future__ import annotations

import socket
from contextlib import contextmanager
from typing import Any, Generator, Iterable, Optional

from librouteros import connect
from librouteros.exceptions import LibRouterosError


class MikroTikError(Exception):
    """Raised when a MikroTik operation fails."""

    def __init__(self, message: str, code: str = "mikrotik_error"):
        super().__init__(message)
        self.code = code


class MikroTikClient:
    """Thin wrapper around librouteros with helpers for common checks."""

    def __init__(
        self,
        host: str,
        username: str,
        password: str,
        port: int = 8728,
        timeout: int = 8,
    ):
        self.host = host.strip()
        self.username = username.strip()
        self.password = password
        self.port = int(port)
        self.timeout = timeout
        self._api = None

    def ping_host(self) -> dict[str, Any]:
        """TCP reachability check against the API port (no ICMP root required)."""
        try:
            with socket.create_connection((self.host, self.port), timeout=self.timeout):
                return {
                    "ok": True,
                    "message": f"Host {self.host}:{self.port} reachable",
                }
        except socket.timeout:
            return {
                "ok": False,
                "message": f"Timeout connecting to {self.host}:{self.port}",
            }
        except OSError as exc:
            return {
                "ok": False,
                "message": f"Cannot reach {self.host}:{self.port} — {exc}",
            }

    def connect(self):
        """Open an authenticated RouterOS API session."""
        if self._api is not None:
            return self._api
        try:
            self._api = connect(
                host=self.host,
                username=self.username,
                password=self.password,
                port=self.port,
                timeout=self.timeout,
            )
            return self._api
        except LibRouterosError as exc:
            raise MikroTikError(
                f"Authentication / API connection failed: {exc}",
                code="auth_failed",
            ) from exc
        except (OSError, ValueError, TypeError) as exc:
            raise MikroTikError(
                f"Connection error: {exc}",
                code="connection_error",
            ) from exc

    def disconnect(self) -> None:
        if self._api is not None:
            try:
                self._api.close()
            except Exception:
                pass
            self._api = None

    def path(self, *segments: str):
        api = self.connect()
        return api.path(*segments)

    def list(self, *segments: str) -> list[dict[str, Any]]:
        try:
            return list(self.path(*segments))
        except LibRouterosError as exc:
            raise MikroTikError(str(exc), code="api_error") from exc
        except (OSError, ConnectionError) as exc:
            raise MikroTikError(str(exc), code="api_error") from exc

    def call(self, *segments: str, **kwargs) -> Iterable[dict[str, Any]]:
        try:
            return self.path(*segments)(**kwargs)
        except LibRouterosError as exc:
            raise MikroTikError(str(exc), code="api_error") from exc
        except (OSError, ConnectionError) as exc:
            raise MikroTikError(str(exc), code="api_error") from exc

    def add(self, *segments: str, **kwargs) -> Any:
        try:
            return self.path(*segments).add(**kwargs)
        except LibRouterosError as exc:
            raise MikroTikError(str(exc), code="api_error") from exc
        except (OSError, ConnectionError) as exc:
            raise MikroTikError(str(exc), code="api_error") from exc

    def remove(self, *segments: str, item_id: str, missing_ok: bool = False) -> None:
        try:
            self.path(*segments).remove(item_id)
        except LibRouterosError as exc:
            msg = str(exc)
            if missing_ok and "no such item" in msg.lower():
                return
            raise MikroTikError(msg, code="api_error") from exc
        except (OSError, ConnectionError) as exc:
            raise MikroTikError(str(exc), code="api_error") from exc

    def update(self, *segments: str, **kwargs) -> None:
        try:
            self.path(*segments).update(**kwargs)
        except LibRouterosError as exc:
            raise MikroTikError(str(exc), code="api_error") from exc

    def cmd(self, command: str, **kwargs) -> list[dict[str, Any]]:
        """Run a raw RouterOS API command word, e.g. /resolve."""
        try:
            api = self.connect()
            return list(api(command, **kwargs))
        except LibRouterosError as exc:
            raise MikroTikError(str(exc), code="api_error") from exc

    def first(self, *segments: str) -> Optional[dict[str, Any]]:
        rows = self.list(*segments)
        return rows[0] if rows else None


@contextmanager
def mikrotik_session(
    host: str,
    username: str,
    password: str,
    port: int = 8728,
    timeout: int = 8,
) -> Generator[MikroTikClient, None, None]:
    client = MikroTikClient(host, username, password, port=port, timeout=timeout)
    try:
        yield client
    finally:
        client.disconnect()

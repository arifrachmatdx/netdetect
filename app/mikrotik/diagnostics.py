"""Router readiness / health diagnostics."""

from __future__ import annotations

from typing import Any

from .client import MikroTikClient, MikroTikError


def _status(ok: bool, label: str, detail: str, severity: str = "info") -> dict[str, Any]:
    return {
        "ok": ok,
        "label": label,
        "detail": detail,
        "severity": severity if not ok else "ok",
    }


def run_diagnostics(client: MikroTikClient) -> dict[str, Any]:
    """
    Diagnose MikroTik readiness after a successful API login.

    Checks:
      a. API service enabled
      b. DNS allow-remote-requests
      c. RouterOS version
      d. Permission / access errors
    """
    checks: list[dict[str, Any]] = []
    permissions_ok = True
    permission_notes: list[str] = []
    routeros_version = "Unknown"
    identity = "Unknown"
    overall_ok = True

    # --- Identity / version ---
    try:
        resource = client.first("system", "resource") or {}
        identity_row = client.first("system", "identity") or {}
        routeros_version = resource.get("version", "Unknown")
        identity = identity_row.get("name", "Unknown")
        architecture = resource.get("architecture-name", "-")
        board = resource.get("board-name", "-")
        checks.append(
            _status(
                True,
                "RouterOS Version",
                f"{routeros_version} · {identity} · {board} ({architecture})",
            )
        )
    except MikroTikError as exc:
        overall_ok = False
        permissions_ok = False
        permission_notes.append(f"system/resource or identity: {exc}")
        checks.append(
            _status(
                False,
                "RouterOS Version",
                f"Cannot read system info: {exc}",
                severity="error",
            )
        )

    # --- API service ---
    try:
        services = client.list("ip", "service")
        api_svc = next((s for s in services if s.get("name") == "api"), None)
        if api_svc is None:
            overall_ok = False
            checks.append(
                _status(
                    False,
                    "API Service",
                    "API service entry not found on router",
                    severity="error",
                )
            )
        else:
            disabled = str(api_svc.get("disabled", "false")).lower() in ("true", "yes", "1")
            port = api_svc.get("port", "?")
            if disabled:
                overall_ok = False
                checks.append(
                    _status(
                        False,
                        "API Service",
                        f"API service is DISABLED (port {port})",
                        severity="error",
                    )
                )
            else:
                checks.append(
                    _status(
                        True,
                        "API Service",
                        f"API service is ACTIVE on port {port}",
                    )
                )
    except MikroTikError as exc:
        overall_ok = False
        permissions_ok = False
        permission_notes.append(f"ip/service: {exc}")
        checks.append(
            _status(
                False,
                "API Service",
                f"Cannot read IP services (permission?): {exc}",
                severity="error",
            )
        )

    # --- DNS allow-remote-requests ---
    try:
        dns = client.first("ip", "dns") or {}
        allow_remote = str(dns.get("allow-remote-requests", "false")).lower() in (
            "true",
            "yes",
            "1",
        )
        servers = dns.get("servers", "-") or "-"
        if allow_remote:
            checks.append(
                _status(
                    True,
                    "DNS Allow Remote Requests",
                    f"Enabled · upstream servers: {servers}",
                )
            )
        else:
            # Warning — dashboard DNS cache may still work locally, but remote DNS won't
            overall_ok = False
            checks.append(
                _status(
                    False,
                    "DNS Allow Remote Requests",
                    "Disabled — clients may not use this router as DNS. "
                    "Enable under IP → DNS → Allow Remote Requests.",
                    severity="warning",
                )
            )
    except MikroTikError as exc:
        overall_ok = False
        permissions_ok = False
        permission_notes.append(f"ip/dns: {exc}")
        checks.append(
            _status(
                False,
                "DNS Allow Remote Requests",
                f"Cannot read DNS settings (permission?): {exc}",
                severity="error",
            )
        )

    # --- Permission probes for features used by the dashboard ---
    feature_paths = [
        ("DHCP Leases", ("ip", "dhcp-server", "lease")),
        ("DNS Cache", ("ip", "dns", "cache")),
        ("DNS Static (Blocklist)", ("ip", "dns", "static")),
    ]
    for label, path in feature_paths:
        try:
            # Just try reading; empty list is fine
            client.list(*path)
            checks.append(_status(True, f"Access: {label}", f"OK — can read {'/'.join(path)}"))
        except MikroTikError as exc:
            permissions_ok = False
            overall_ok = False
            permission_notes.append(f"{'/'.join(path)}: {exc}")
            checks.append(
                _status(
                    False,
                    f"Access: {label}",
                    f"Insufficient permission or API error: {exc}",
                    severity="error",
                )
            )

    # --- Aggregated permissions check ---
    if permissions_ok:
        checks.append(
            _status(
                True,
                "Permissions",
                "User has sufficient rights for monitoring & DNS static management",
            )
        )
    else:
        checks.append(
            _status(
                False,
                "Permissions",
                "; ".join(permission_notes) or "One or more required paths are inaccessible",
                severity="error",
            )
        )

    return {
        "ok": overall_ok,
        "identity": identity,
        "version": routeros_version,
        "host": client.host,
        "port": client.port,
        "username": client.username,
        "checks": checks,
        "permission_notes": permission_notes,
    }

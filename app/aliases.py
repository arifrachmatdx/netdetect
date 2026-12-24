"""Persistent friendly names (aliases) for devices, keyed by MAC address."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.mikrotik.services import _normalize_mac

ALIASES_PATH = Path(__file__).resolve().parent.parent / "data" / "device_aliases.json"

# Seed aliases from known friends (MAC → display name)
DEFAULT_ALIASES: dict[str, str] = {
    "38:68:93:71:14:48": "Bombom",  # DESKTOP-FEUFANT
    "9C:29:76:F7:17:55": "Naufal",  # Realme
    "30:C9:AB:FC:4A:2F": "Faris",  # DESKTOP-D25FIV9
    "BA:77:72:7C:3B:B0": "Arby",  # LAPTOP-4DB6884V
}


def _ensure_file() -> None:
    ALIASES_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not ALIASES_PATH.exists():
        save_aliases(DEFAULT_ALIASES.copy())


def load_aliases() -> dict[str, str]:
    _ensure_file()
    try:
        raw = json.loads(ALIASES_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        raw = {}
    out: dict[str, str] = {}
    for mac, name in {**DEFAULT_ALIASES, **(raw or {})}.items():
        nmac = _normalize_mac(mac)
        name = str(name or "").strip()
        if nmac and name:
            out[nmac] = name
    return out


def save_aliases(aliases: dict[str, str]) -> dict[str, str]:
    ALIASES_PATH.parent.mkdir(parents=True, exist_ok=True)
    cleaned: dict[str, str] = {}
    for mac, name in (aliases or {}).items():
        nmac = _normalize_mac(mac)
        name = str(name or "").strip()
        if nmac and name:
            cleaned[nmac] = name
    ALIASES_PATH.write_text(
        json.dumps(cleaned, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return cleaned


def set_alias(mac: str, name: str) -> dict[str, str]:
    aliases = load_aliases()
    nmac = _normalize_mac(mac)
    name = (name or "").strip()
    if not nmac:
        raise ValueError("MAC tidak valid")
    if not name:
        aliases.pop(nmac, None)
    else:
        aliases[nmac] = name
    return save_aliases(aliases)


def enrich_lease(lease: dict[str, Any], aliases: dict[str, str] | None = None) -> dict[str, Any]:
    """Attach display alias; keep original hostname as raw_hostname."""
    aliases = aliases if aliases is not None else load_aliases()
    row = dict(lease)
    mac = _normalize_mac(row.get("mac_address"))
    raw = (row.get("hostname") or "-").strip() or "-"
    row["raw_hostname"] = raw
    if mac and mac in aliases:
        row["hostname"] = aliases[mac]
        row["alias"] = aliases[mac]
    else:
        row["alias"] = None
    return row

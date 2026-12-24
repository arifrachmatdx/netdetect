"""Known friendly device names seeded for every router."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.mikrotik.services import _normalize_mac
from app.models import DeviceAlias

# MAC → nama tampilan (dari data teman yang sudah dikonfirmasi)
DEFAULT_DEVICE_ALIASES: dict[str, str] = {
    "38:68:93:71:14:48": "Bombom",  # DESKTOP-FEUFANT
    "9C:29:76:F7:17:55": "Naufal",  # Realme
    "30:C9:AB:FC:4A:2F": "Faris",  # DESKTOP-D25FIV9
    "BA:77:72:7C:3B:B0": "Arby",  # LAPTOP-4DB6884V
}


def seed_default_aliases(db: Session, router_id: int) -> int:
    """Insert/update default friend aliases for a router. Returns count touched."""
    touched = 0
    for mac, alias in DEFAULT_DEVICE_ALIASES.items():
        mac_n = _normalize_mac(mac)
        if not mac_n:
            continue
        row = (
            db.query(DeviceAlias)
            .filter(DeviceAlias.router_id == router_id, DeviceAlias.mac_address == mac_n)
            .first()
        )
        if row:
            if row.alias != alias:
                row.alias = alias
                touched += 1
        else:
            db.add(DeviceAlias(router_id=router_id, mac_address=mac_n, alias=alias))
            touched += 1
    if touched:
        db.commit()
    return touched

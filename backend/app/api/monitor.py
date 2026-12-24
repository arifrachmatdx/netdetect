from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_owned_router, mikrotik_client_for
from app.mikrotik import (
    MikroTikError,
    block_domain,
    block_domain_for_device,
    fix_block_readiness,
    force_hotspot_relogin,
    get_block_readiness,
    get_blocked_domains,
    get_dhcp_leases,
    get_dns_cache,
    get_hotspot_status,
    list_device_blocks,
    test_domain_resolution,
    unblock_domain,
    unblock_domain_for_device,
)
from app.mikrotik.services import _normalize_mac
from app.models import DeviceAlias, Router
from app.schemas import AliasSet, BlockDomainIn, DeviceBlockIn, ForceReloginIn

router = APIRouter(prefix="/routers/{router_id}", tags=["monitor"])


def _enrich_leases(leases: list[dict], db: Session, router_id: int) -> list[dict]:
    aliases = {
        a.mac_address: a.alias
        for a in db.query(DeviceAlias).filter(DeviceAlias.router_id == router_id).all()
    }
    out = []
    for lease in leases:
        row = dict(lease)
        mac = _normalize_mac(row.get("mac_address"))
        raw = (row.get("hostname") or "-").strip() or "-"
        row["raw_hostname"] = raw
        if mac and mac in aliases:
            row["hostname"] = aliases[mac]
            row["alias"] = aliases[mac]
        else:
            row["alias"] = None
        out.append(row)
    return out


@router.get("/leases")
def leases(router_obj: Router = Depends(get_owned_router), db: Session = Depends(get_db)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        data = get_dhcp_leases(client)
        return {"ok": True, "leases": _enrich_leases(data, db, router_obj.id), "count": len(data)}
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.get("/dns-cache")
def dns_cache(limit: int = 40, router_obj: Router = Depends(get_owned_router)):
    limit = max(1, min(limit, 100))
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        entries = get_dns_cache(client, limit=limit)
        blocked = {b["name"].lower() for b in get_blocked_domains(client)}
        for entry in entries:
            entry["blocked"] = entry["name"].lower() in blocked or any(
                entry["name"].lower().endswith("." + b) for b in blocked
            )
        return {"ok": True, "entries": entries, "count": len(entries)}
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.get("/blocked")
def blocked(router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        rows = get_blocked_domains(client)
        return {"ok": True, "blocked": rows, "count": len(rows)}
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.post("/block")
def block(payload: BlockDomainIn, router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return block_domain(client, payload.domain, category=payload.category)
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.post("/unblock")
def unblock(payload: dict, router_obj: Router = Depends(get_owned_router)):
    domain = (payload.get("domain") or "").strip() or None
    item_id = (payload.get("id") or "").strip() or None
    if not domain and not item_id:
        raise HTTPException(status_code=400, detail="Domain atau id wajib")
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return unblock_domain(client, domain=domain, item_id=item_id)
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.get("/block-readiness")
def block_readiness(router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return {"ok": True, "readiness": get_block_readiness(client)}
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.post("/fix-block-readiness")
def fix_readiness(router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return fix_block_readiness(client)
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.post("/test-block")
def test_block(payload: BlockDomainIn, router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return test_domain_resolution(client, payload.domain)
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.get("/hotspot")
def hotspot(router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return get_hotspot_status(client)
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.post("/hotspot/force-relogin")
def hotspot_relogin(payload: ForceReloginIn, router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return force_hotspot_relogin(client, clear_cookies=True, mac_addresses=payload.mac_addresses)
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.get("/device-blocks")
def device_blocks(router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        rows = list_device_blocks(client)
        return {"ok": True, "blocks": rows, "count": len(rows)}
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.post("/device-block")
def device_block(payload: DeviceBlockIn, router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return block_domain_for_device(
            client,
            domain=payload.domain,
            mac_address=payload.mac_address,
            ip_address=payload.ip_address,
            hostname=payload.hostname,
            category=payload.category,
        )
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.post("/device-unblock")
def device_unblock(payload: dict, router_obj: Router = Depends(get_owned_router)):
    rule_id = (payload.get("rule_id") or payload.get("id") or "").strip()
    if not rule_id:
        raise HTTPException(status_code=400, detail="rule_id wajib")
    client = mikrotik_client_for(router_obj)
    try:
        client.connect()
        return unblock_domain_for_device(client, rule_id)
    except MikroTikError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        client.disconnect()


@router.get("/aliases")
def get_aliases(router_obj: Router = Depends(get_owned_router), db: Session = Depends(get_db)):
    rows = db.query(DeviceAlias).filter(DeviceAlias.router_id == router_obj.id).all()
    return {"ok": True, "aliases": {r.mac_address: r.alias for r in rows}}


@router.post("/aliases")
def set_alias(payload: AliasSet, router_obj: Router = Depends(get_owned_router), db: Session = Depends(get_db)):
    mac = _normalize_mac(payload.mac_address)
    if not mac:
        raise HTTPException(status_code=400, detail="MAC tidak valid")
    name = (payload.alias or "").strip()
    row = (
        db.query(DeviceAlias)
        .filter(DeviceAlias.router_id == router_obj.id, DeviceAlias.mac_address == mac)
        .first()
    )
    if not name:
        if row:
            db.delete(row)
            db.commit()
        return {"ok": True, "mac_address": mac, "alias": None}
    if row:
        row.alias = name
    else:
        row = DeviceAlias(router_id=router_obj.id, mac_address=mac, alias=name)
        db.add(row)
    db.commit()
    return {"ok": True, "mac_address": mac, "alias": name}

"""High-level MikroTik operations for the dashboard."""

from __future__ import annotations

from typing import Any

from .client import MikroTikClient, MikroTikError

# Marker comment so we only manage entries created by this app
BLOCK_COMMENT_PREFIX = "nd-block:"
BLOCK_CAT_MARKER = "nd-block:cat="


def get_dhcp_leases(client: MikroTikClient) -> list[dict[str, Any]]:
    """Return active / bound DHCP leases, enriched with Hotspot login status."""
    rows = client.list("ip", "dhcp-server", "lease")

    hotspot_by_mac: dict[str, dict[str, Any]] = {}
    try:
        for row in client.list("ip", "hotspot", "active"):
            mac = _normalize_mac(row.get("mac-address"))
            if mac:
                hotspot_by_mac[mac] = {
                    "user": row.get("user", "-"),
                    "address": row.get("address", "-"),
                    "login_by": row.get("login-by", "-"),
                }
    except MikroTikError:
        pass

    leases: list[dict[str, Any]] = []
    for row in rows:
        status = row.get("status", "")
        mac = row.get("mac-address", "-")
        mac_norm = _normalize_mac(mac)
        hs = hotspot_by_mac.get(mac_norm)
        leases.append(
            {
                "id": row.get(".id", ""),
                "address": row.get("address", "-"),
                "mac_address": mac,
                "hostname": row.get("host-name") or row.get("comment") or "-",
                "server": row.get("server", "-"),
                "status": status or "-",
                "active": status == "bound",
                "last_seen": row.get("last-seen", "-"),
                "expires_after": row.get("expires-after", "-"),
                "hotspot_logged_in": bool(hs),
                "hotspot_user": (hs or {}).get("user"),
            }
        )
    # Hotspot-logged + active first
    leases.sort(key=lambda x: (not x["hotspot_logged_in"], not x["active"], x["address"]))
    return leases


def get_dns_cache(client: MikroTikClient, limit: int = 40) -> list[dict[str, Any]]:
    """
    Return a short, unique domain list from DNS cache (for the dashboard log).

    Deduplicates by name, prefers A/AAAA client lookups, skips static rows.
    """
    try:
        rows = client.list("ip", "dns", "cache")
    except MikroTikError:
        try:
            rows = client.list("ip", "dns", "cache", "all")
        except MikroTikError:
            rows = []

    # name -> {hits, type, data, id}
    unique: dict[str, dict[str, Any]] = {}
    for row in rows:
        name = (row.get("name") or "").strip().lower()
        if not name:
            continue
        if str(row.get("static", "false")).lower() in ("true", "yes", "1"):
            continue
        rtype = (row.get("type") or "").upper()
        # Prefer address records; still keep CNAME etc. if first seen
        existing = unique.get(name)
        if existing is None:
            unique[name] = {
                "id": row.get(".id", ""),
                "name": name,
                "type": rtype or "-",
                "data": row.get("data", "-"),
                "hits": 1,
            }
            continue
        existing["hits"] += 1
        if existing["type"] not in ("A", "AAAA") and rtype in ("A", "AAAA"):
            existing["type"] = rtype
            existing["data"] = row.get("data", existing["data"])
            existing["id"] = row.get(".id", existing["id"])

    entries = list(unique.values())
    # More lookups first, then name
    entries.sort(key=lambda e: (-e["hits"], e["name"]))
    return entries[: max(1, min(limit, 100))]


def get_blocked_domains(client: MikroTikClient) -> list[dict[str, Any]]:
    """List DNS static entries managed by this app (and other static A→127.0.0.1)."""
    rows = client.list("ip", "dns", "static")
    blocked: list[dict[str, Any]] = []
    for row in rows:
        name = row.get("name", "")
        address = row.get("address", "")
        comment = row.get("comment", "") or ""
        # Treat sinkhole (127.0.0.1 / ::1) static A/AAAA as blocked
        is_sinkhole = address in ("127.0.0.1", "::1", "0.0.0.0")
        is_ours = comment.startswith(BLOCK_COMMENT_PREFIX)
        if name and (is_ours or is_sinkhole):
            category = _category_from_comment(comment, name)
            blocked.append(
                {
                    "id": row.get(".id", ""),
                    "name": name,
                    "address": address,
                    "comment": comment,
                    "category": category,
                    "managed": is_ours,
                    "disabled": str(row.get("disabled", "false")).lower()
                    in ("true", "yes", "1"),
                }
            )
    blocked.sort(key=lambda x: (x["category"].lower(), x["name"]))
    return blocked


def block_domain(client: MikroTikClient, domain: str, category: str = "") -> dict[str, Any]:
    """
    Block a domain (+ www variant) via DNS static sinkhole → 127.0.0.1.
    Category groups many related domains (e.g. Roblox) in the UI.
    """
    domain = _normalize_domain(domain)
    if not domain:
        raise MikroTikError("Domain name is required", code="validation")

    cat = _sanitize_category(category) or _infer_category(domain)
    if not cat:
        raise MikroTikError("Category name is required", code="validation")

    targets = [domain]
    if not domain.startswith("www."):
        targets.append(f"www.{domain}")

    existing = {
        item["name"].lower(): item
        for item in get_blocked_domains(client)
        if not item["disabled"]
    }
    added: list[str] = []
    already: list[str] = []
    ids: list[str] = []
    comment = f"{BLOCK_CAT_MARKER}{cat}"

    for name in targets:
        if name.lower() in existing:
            already.append(name)
            ids.append(existing[name.lower()]["id"])
            continue
        item_id = client.add(
            "ip",
            "dns",
            "static",
            name=name,
            address="127.0.0.1",
            comment=comment,
        )
        added.append(name)
        ids.append(str(item_id))

    _safe_flush_cache(client)
    return {
        "ok": True,
        "already": len(added) == 0,
        "domain": domain,
        "category": cat,
        "added": added,
        "already_blocked": already,
        "id": ids[0] if ids else None,
    }


def unblock_domain(client: MikroTikClient, domain: str | None = None, item_id: str | None = None) -> dict[str, Any]:
    """Remove a DNS static block entry by id or domain name (also removes www twin)."""
    if not item_id and not domain:
        raise MikroTikError("Provide domain or item id to unblock", code="validation")

    blocked = get_blocked_domains(client)
    removed: list[str] = []

    def _remove_ids(ids: set[str]) -> None:
        for rid in ids:
            client.remove("ip", "dns", "static", item_id=rid, missing_ok=True)
            removed.append(rid)

    if item_id:
        match = next((b for b in blocked if b["id"] == item_id), None)
        names: set[str] = set()
        if match:
            base = _normalize_domain(match["name"])
            names.update({match["name"].lower(), base, f"www.{base}"})
        elif domain:
            base = _normalize_domain(domain)
            names.update({base, f"www.{base}"})
        else:
            # Stale id (already removed as www twin of a previous unblock) — treat as OK
            _safe_flush_cache(client)
            return {"ok": True, "id": item_id, "removed": [], "already_gone": True}

        ids = {item["id"] for item in blocked if item["name"].lower() in names}
        ids.add(item_id)
        _remove_ids(ids)
        _safe_flush_cache(client)
        return {"ok": True, "id": item_id, "removed": removed}

    domain = _normalize_domain(domain or "")
    names = {domain, f"www.{domain}"}
    ids = {item["id"] for item in blocked if item["name"].lower() in names}
    _remove_ids(ids)
    if not removed:
        raise MikroTikError(f"No blocked entry found for {domain}", code="not_found")
    _safe_flush_cache(client)
    return {"ok": True, "domain": domain, "removed": removed}


def get_block_readiness(client: MikroTikClient) -> dict[str, Any]:
    """Check whether WiFi clients will honor DNS Static blocks."""
    dns = client.first("ip", "dns") or {}
    allow_remote = _truthy(dns.get("allow-remote-requests"))
    upstream = dns.get("servers") or "-"

    networks = []
    for row in client.list("ip", "dhcp-server", "network"):
        address = row.get("address", "")
        gateway = (row.get("gateway") or "").strip()
        dns_servers = (row.get("dns-server") or "").strip()
        parts = [p.strip() for p in dns_servers.split(",") if p.strip()]
        if gateway:
            ok = gateway in parts
        else:
            ok = bool(parts)
        networks.append(
            {
                "id": row.get(".id", ""),
                "address": address,
                "gateway": gateway or "-",
                "dns_servers": dns_servers or "(kosong)",
                "ok": ok,
            }
        )

    networks_ok = all(n["ok"] for n in networks) if networks else True
    ready = allow_remote and networks_ok
    return {
        "ok": ready,
        "allow_remote_requests": allow_remote,
        "upstream_dns": upstream,
        "networks": networks,
        "needs_fix": not ready,
        "hint": (
            "Blokir domain dari NetDetect berlaku untuk seluruh WiFi yang memakai DNS router."
            if ready
            else "Klik 'Perbaiki agar blokir bekerja' supaya semua perangkat WiFi memakai DNS MikroTik."
        ),
    }


def fix_block_readiness(client: MikroTikClient) -> dict[str, Any]:
    """
    Enable Allow Remote Requests and set each DHCP network's DNS to its gateway.
    So clients use MikroTik DNS and honor DNS Static blocks from NetDetect.
    """
    actions: list[str] = []

    dns = client.first("ip", "dns") or {}
    if not _truthy(dns.get("allow-remote-requests")):
        try:
            client.cmd("/ip/dns/set", **{"allow-remote-requests": "yes"})
        except MikroTikError:
            client.update("ip", "dns", **{"allow-remote-requests": "yes"})
        actions.append("Allow Remote Requests diaktifkan")

    for row in client.list("ip", "dhcp-server", "network"):
        item_id = row.get(".id")
        gateway = (row.get("gateway") or "").strip()
        dns_servers = (row.get("dns-server") or "").strip()
        if not item_id or not gateway:
            continue
        parts = [p.strip() for p in dns_servers.split(",") if p.strip()]
        if gateway in parts:
            continue
        client.update(
            "ip",
            "dhcp-server",
            "network",
            **{".id": item_id, "dns-server": gateway},
        )
        actions.append(f"DNS DHCP {row.get('address')} → {gateway}")

    readiness = get_block_readiness(client)
    return {
        "ok": True,
        "actions": actions or ["Tidak ada perubahan — sudah sesuai"],
        "readiness": readiness,
    }


def get_hotspot_status(client: MikroTikClient) -> dict[str, Any]:
    """Summarize Hotspot servers and currently logged-in users."""
    try:
        servers = client.list("ip", "hotspot")
    except MikroTikError as exc:
        return {"ok": False, "enabled": False, "error": str(exc), "servers": [], "active": []}

    server_rows = []
    for row in servers:
        disabled = _truthy(row.get("disabled"))
        server_rows.append(
            {
                "name": row.get("name", "-"),
                "interface": row.get("interface", "-"),
                "profile": row.get("profile", "-"),
                "enabled": not disabled,
            }
        )

    try:
        active = client.list("ip", "hotspot", "active")
    except MikroTikError:
        active = []

    active_rows = [
        {
            "id": row.get(".id", ""),
            "user": row.get("user", "-"),
            "address": row.get("address", "-"),
            "mac_address": row.get("mac-address", "-"),
            "uptime": row.get("uptime", "-"),
            "login_by": row.get("login-by", "-"),
        }
        for row in active
    ]

    enabled = any(s["enabled"] for s in server_rows)
    return {
        "ok": True,
        "enabled": enabled,
        "servers": server_rows,
        "active": active_rows,
        "active_count": len(active_rows),
    }


def force_hotspot_relogin(
    client: MikroTikClient,
    clear_cookies: bool = True,
    mac_addresses: list[str] | None = None,
) -> dict[str, Any]:
    """
    Kick Hotspot sessions so users must log in again.

    If mac_addresses is provided, only those devices are kicked.
    Otherwise all active Hotspot sessions are removed.
    """
    status = get_hotspot_status(client)
    if not status.get("enabled"):
        raise MikroTikError(
            "Hotspot tidak aktif di router ini. Tidak ada login portal untuk dipaksa ulang.",
            code="no_hotspot",
        )

    target_macs = None
    if mac_addresses is not None:
        target_macs = {_normalize_mac(m) for m in mac_addresses if _normalize_mac(m)}
        if not target_macs:
            raise MikroTikError("Pilih minimal satu perangkat (MAC).", code="validation")

    removed_active = 0
    matched_users: list[str] = []
    for row in client.list("ip", "hotspot", "active"):
        mac = _normalize_mac(row.get("mac-address"))
        if target_macs is not None and mac not in target_macs:
            continue
        item_id = row.get(".id")
        if item_id:
            client.remove("ip", "hotspot", "active", item_id=item_id)
            removed_active += 1
            matched_users.append(f"{row.get('user', '?')} ({row.get('address', mac)})")

    removed_cookies = 0
    if clear_cookies:
        try:
            for row in client.list("ip", "hotspot", "cookie"):
                mac = _normalize_mac(row.get("mac-address"))
                if target_macs is not None and mac not in target_macs:
                    continue
                item_id = row.get(".id")
                if item_id:
                    client.remove("ip", "hotspot", "cookie", item_id=item_id)
                    removed_cookies += 1
        except MikroTikError:
            pass

    removed_hosts = 0
    try:
        for row in client.list("ip", "hotspot", "host"):
            mac = _normalize_mac(row.get("mac-address"))
            if target_macs is not None and mac not in target_macs:
                continue
            item_id = row.get(".id")
            if item_id:
                client.remove("ip", "hotspot", "host", item_id=item_id)
                removed_hosts += 1
    except MikroTikError:
        pass

    if target_macs is not None:
        if removed_active == 0 and removed_hosts == 0 and removed_cookies == 0:
            return {
                "ok": True,
                "removed_active": 0,
                "removed_cookies": 0,
                "removed_hosts": 0,
                "targets": sorted(target_macs),
                "message": (
                    "Tidak ada sesi Hotspot aktif untuk perangkat yang dipilih. "
                    "Perangkat mungkin belum login Hotspot, atau sudah logout."
                ),
            }
        who = ", ".join(matched_users) if matched_users else ", ".join(sorted(target_macs))
        return {
            "ok": True,
            "removed_active": removed_active,
            "removed_cookies": removed_cookies,
            "removed_hosts": removed_hosts,
            "targets": sorted(target_macs),
            "message": (
                f"Login ulang dipaksa untuk: {who}. "
                "Perangkat tersebut harus login Hotspot lagi."
            ),
        }

    return {
        "ok": True,
        "removed_active": removed_active,
        "removed_cookies": removed_cookies,
        "removed_hosts": removed_hosts,
        "message": (
            f"Semua sesi Hotspot dihentikan ({removed_active} user). "
            "Pengguna WiFi harus login lagi di portal MikroTik."
        ),
    }


def test_domain_resolution(client: MikroTikClient, domain: str) -> dict[str, Any]:
    """Resolve domain via MikroTik DNS to verify sinkhole block."""
    domain = _normalize_domain(domain)
    if not domain:
        raise MikroTikError("Domain name is required", code="validation")

    _safe_flush_cache(client)

    blocked_names = {b["name"].lower() for b in get_blocked_domains(client)}
    in_static = domain.lower() in blocked_names or f"www.{domain}".lower() in blocked_names

    resolved = None
    error = None
    try:
        rows = client.cmd("/resolve", **{"domain-name": domain})
        if rows:
            resolved = rows[0].get("ret") or rows[0].get("address") or str(rows[0])
    except MikroTikError as exc:
        error = str(exc)
        # Fallback: look at static entry address
        for item in get_blocked_domains(client):
            if item["name"].lower() == domain.lower():
                resolved = item["address"]
                error = None
                break

    is_sinkhole = str(resolved) in ("127.0.0.1", "::1", "0.0.0.0")
    return {
        "ok": True,
        "domain": domain,
        "resolved": resolved,
        "in_blocklist": in_static,
        "blocked_effectively": is_sinkhole,
        "error": error,
        "message": (
            f"{domain} terarahkan ke {resolved} — blokir DNS aktif di router."
            if is_sinkhole
            else (
                f"{domain} masih resolve ke {resolved}. "
                "Pastikan domain ada di daftar blokir, lalu minta perangkat reconnect WiFi."
                if resolved
                else f"Tidak bisa resolve {domain}: {error or 'unknown'}"
            )
        ),
    }


def _sanitize_category(category: str) -> str:
    value = " ".join((category or "").strip().split())
    # Keep MikroTik comments readable and parseable
    for ch in ("|", "\n", "\r", "\t"):
        value = value.replace(ch, " ")
    return value[:48].strip()


def _is_roblox_domain(domain: str) -> bool:
    x = (domain or "").lower()
    return (
        x == "roblox.com"
        or x.endswith(".roblox.com")
        or x == "rbxcdn.com"
        or x.endswith(".rbxcdn.com")
        or x == "rbx.com"
        or x.endswith(".rbx.com")
    )


def _infer_category(domain: str) -> str:
    if _is_roblox_domain(domain):
        return "Roblox"
    return ""


def _category_from_comment(comment: str, domain: str) -> str:
    c = comment or ""
    if c.startswith(BLOCK_CAT_MARKER):
        cat = _sanitize_category(c[len(BLOCK_CAT_MARKER) :])
        if cat:
            return cat
    inferred = _infer_category(domain)
    return inferred or "Lainnya"


def _normalize_domain(domain: str) -> str:
    domain = (domain or "").strip().lower()
    # Strip scheme / path if pasted as URL
    for prefix in ("https://", "http://"):
        if domain.startswith(prefix):
            domain = domain[len(prefix) :]
    domain = domain.split("/")[0].split("?")[0]
    if domain.startswith("www."):
        domain = domain[4:]
    return domain.rstrip(".")


def _truthy(value: Any) -> bool:
    return str(value).lower() in ("true", "yes", "1")


def _normalize_mac(value: Any) -> str:
    """Normalize MAC to uppercase AA:BB:CC:DD:EE:FF for comparisons."""
    raw = str(value or "").strip().upper().replace("-", ":")
    if not raw or raw == "-":
        return ""
    parts = [p for p in raw.split(":") if p]
    if len(parts) != 6:
        return raw
    return ":".join(p.zfill(2) for p in parts)


def _safe_flush_cache(client: MikroTikClient) -> None:
    """Best-effort DNS cache flush so blocks apply immediately."""
    try:
        api = client.connect()
        list(api("/ip/dns/cache/flush"))
    except Exception:
        pass

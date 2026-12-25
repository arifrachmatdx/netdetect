"""Per-device domain blocking via MikroTik address-list + TLS-host + firewall filter."""

from __future__ import annotations

import hashlib
import re
from typing import Any

from .client import MikroTikClient, MikroTikError
from .services import _normalize_domain, _normalize_mac, get_dhcp_leases

COMMENT_PREFIX = "nd-pd|"

# Extra FQDNs resolved into address-list (IP-based).
YOUTUBE_FQDNS = [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtu.be",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
    "youtubei.googleapis.com",
    "ytimg.com",
    "www.ytimg.com",
    "i.ytimg.com",
    "s.ytimg.com",
    "googlevideo.com",
    "www.googlevideo.com",
    "yt3.ggpht.com",
]

# TLS SNI patterns (glob) — catches CDN hosts that plain FQDN lists miss.
# On ROS 6.49/mmips only broad substring globs like *youtube* stay usable;
# patterns such as *.googlevideo.com often show as invalid.
YOUTUBE_TLS = [
    "*youtube*",
    "*googlevideo*",
    "*ytimg*",
]

ROBLOX_FQDNS = [
    "roblox.com",
    "www.roblox.com",
    "roblox.qq.com",
    "rbxcdn.com",
    "www.rbxcdn.com",
    "rbx.com",
    "www.rbx.com",
]

ROBLOX_TLS = [
    "*roblox*",
    "*rbxcdn*",
    "*rbx.com*",
]

ANTIGRAVITY_FQDNS = [
    "antigravity.google",
    "www.antigravity.google",
    "cloudcode-pa.googleapis.com",
    "daily-cloudcode-pa.sandbox.googleapis.com",
    "antigravity-auto-updater-974169037036.us-central1.run.app",
]

ANTIGRAVITY_TLS = [
    "*antigravity*",
    "*cloudcode-pa*",
]

CURSOR_FQDNS = [
    "cursor.com",
    "www.cursor.com",
    "cursor.sh",
    "www.cursor.sh",
    "api2.cursor.sh",
    "api3.cursor.sh",
    "api4.cursor.sh",
    "api5.cursor.sh",
    "repo42.cursor.sh",
    "authenticate.cursor.sh",
    "authenticator.cursor.sh",
    "prod.authentication.cursor.sh",
    "authentication.cursor.sh",
    "cursorapi.com",
    "www.cursorapi.com",
    "marketplace.cursorapi.com",
    "cursor-cdn.com",
    "www.cursor-cdn.com",
]

CURSOR_TLS = [
    "*cursor.sh*",
    "*cursor.com*",
    "*cursorapi*",
    "*cursor-cdn*",
]


def _rule_id(mac: str, domain: str) -> str:
    key = f"{_normalize_mac(mac)}|{_normalize_domain(domain)}"
    return hashlib.sha1(key.encode()).hexdigest()[:10]


def _client_list(rid: str) -> str:
    return f"ndc{rid}"


def _domain_list(rid: str) -> str:
    return f"ndd{rid}"


def _sanitize_category(category: str) -> str:
    value = " ".join((category or "").strip().split())
    value = value.replace("|", " ").replace("\n", " ").replace("\r", " ")
    return value[:48].strip()


def _infer_category(domain: str) -> str:
    x = (domain or "").lower()
    if (
        x == "roblox.com"
        or x.endswith(".roblox.com")
        or x == "rbxcdn.com"
        or x.endswith(".rbxcdn.com")
        or x == "rbx.com"
        or x.endswith(".rbx.com")
    ):
        return "Roblox"
    if (
        x == "youtube.com"
        or x.endswith(".youtube.com")
        or x == "youtu.be"
        or x.endswith(".youtu.be")
        or x == "googlevideo.com"
        or x.endswith(".googlevideo.com")
        or x == "ytimg.com"
        or x.endswith(".ytimg.com")
    ):
        return "Youtube"
    if "antigravity" in x or "cloudcode-pa" in x:
        return "AI IDE"
    if (
        x == "cursor.com"
        or x.endswith(".cursor.com")
        or x == "cursor.sh"
        or x.endswith(".cursor.sh")
        or "cursorapi" in x
        or "cursor-cdn" in x
    ):
        return "AI IDE"
    return ""


def _is_youtube_target(domain: str, category: str) -> bool:
    cat = (category or "").lower()
    x = (domain or "").lower()
    if "youtube" in cat or "yt" == cat:
        return True
    return (
        x == "youtube.com"
        or x.endswith(".youtube.com")
        or x == "youtu.be"
        or x.endswith(".youtu.be")
        or "googlevideo" in x
        or "ytimg" in x
    )


def _is_roblox_target(domain: str, category: str) -> bool:
    cat = (category or "").lower()
    x = (domain or "").lower()
    if "roblox" in cat:
        return True
    return "roblox" in x or "rbxcdn" in x or x == "rbx.com" or x.endswith(".rbx.com")


def _is_antigravity_target(domain: str, category: str) -> bool:
    cat = (category or "").lower()
    x = (domain or "").lower()
    if "antigravity" in cat:
        return True
    return "antigravity" in x or "cloudcode-pa" in x


def _is_cursor_target(domain: str, category: str) -> bool:
    cat = (category or "").lower()
    x = (domain or "").lower()
    if "cursor" in cat:
        return True
    return (
        x == "cursor.com"
        or x.endswith(".cursor.com")
        or x == "cursor.sh"
        or x.endswith(".cursor.sh")
        or "cursorapi" in x
        or "cursor-cdn" in x
        or "cursorvm" in x
    )


def _fqdns_for_block(domain: str, category: str) -> list[str]:
    base = _normalize_domain(domain)
    names: list[str] = []
    if _is_youtube_target(base, category):
        names.extend(YOUTUBE_FQDNS)
    elif _is_roblox_target(base, category):
        names.extend(ROBLOX_FQDNS)
    elif _is_antigravity_target(base, category):
        names.extend(ANTIGRAVITY_FQDNS)
    elif _is_cursor_target(base, category):
        names.extend(CURSOR_FQDNS)
    else:
        names.append(base)
        if not base.startswith("www."):
            names.append(f"www.{base}")
        if base.count(".") >= 1:
            # also try m. subdomain for common apps
            names.append(f"m.{base}")
    # Always include the requested apex/www
    if base not in names:
        names.insert(0, base)
    www = f"www.{base}"
    if not base.startswith("www.") and www not in names:
        names.insert(1, www)
    # unique preserve order
    seen = set()
    out = []
    for n in names:
        n = n.lower().strip()
        if n and n not in seen:
            seen.add(n)
            out.append(n)
    return out


def _tls_patterns_for_block(domain: str, category: str) -> list[str]:
    """
    TLS-host globs that stay usable on RouterOS 6.49/mmips.
    Broader patterns like *.googlevideo.com often mark as invalid on this platform;
    *youtube* / *roblox* are the reliable ones observed in production.
    """
    base = _normalize_domain(domain)
    if _is_youtube_target(base, category):
        return list(YOUTUBE_TLS)
    if _is_roblox_target(base, category):
        return list(ROBLOX_TLS)
    if _is_antigravity_target(base, category):
        return list(ANTIGRAVITY_TLS)
    if _is_cursor_target(base, category):
        return list(CURSOR_TLS)
    # Prefer substring glob which matches www. and subdomains
    label = base.split(".")[0]
    patterns = [f"*{label}*"]
    seen = set()
    out = []
    for p in patterns:
        if p and p not in seen:
            seen.add(p)
            out.append(p)
    return out


def _is_ipv4(value: str) -> bool:
    return bool(re.match(r"^\d{1,3}(\.\d{1,3}){3}$", (value or "").strip()))


def _device_source_ips(
    client: MikroTikClient,
    mac: str,
    preferred_ip: str | None = None,
) -> list[str]:
    """
    Collect every IPv4 the device may appear as in the forward chain.

    On MikroTik Hotspot, authorized clients often use a translated `to-address`
    (and hotspot/active address) that differs from the DHCP lease IP. Blocking
    only the DHCP IP lets the device bypass the rule.
    """
    mac_n = _normalize_mac(mac)
    found: list[str] = []

    def add(addr: str | None) -> None:
        a = (addr or "").strip().split("/")[0]
        if _is_ipv4(a) and a not in found:
            found.append(a)

    add(preferred_ip)

    try:
        for lease in get_dhcp_leases(client):
            if _normalize_mac(lease.get("mac_address")) == mac_n:
                add(lease.get("address"))
    except MikroTikError:
        pass

    try:
        for row in client.list("ip", "hotspot", "host"):
            if _normalize_mac(row.get("mac-address")) != mac_n:
                continue
            add(row.get("address"))
            add(row.get("to-address"))
    except MikroTikError:
        pass

    try:
        for row in client.list("ip", "hotspot", "active"):
            if _normalize_mac(row.get("mac-address")) != mac_n:
                continue
            add(row.get("address"))
    except MikroTikError:
        pass

    return found


def _make_comment(
    rid: str,
    mac: str,
    domain: str,
    hostname: str = "",
    category: str = "",
) -> str:
    host = (hostname or "-").replace("|", "/")[:40]
    cat = _sanitize_category(category) or _infer_category(domain) or "Lainnya"
    cat = cat.replace("|", "/")[:40]
    return f"{COMMENT_PREFIX}{rid}|{mac}|{domain}|{host}|{cat}"


def _parse_comment(comment: str) -> dict[str, str] | None:
    if not (comment or "").startswith(COMMENT_PREFIX):
        return None
    parts = comment.split("|")
    # nd-pd | rid | mac | domain | host [| category]
    if len(parts) < 4:
        return None
    domain = parts[3]
    category = parts[5] if len(parts) > 5 else ""
    category = _sanitize_category(category) or _infer_category(domain) or "Lainnya"
    return {
        "rule_id": parts[1],
        "mac": parts[2],
        "domain": domain,
        "hostname": parts[4] if len(parts) > 4 else "-",
        "category": category,
    }


def _find_place_before(client: MikroTikClient) -> str | None:
    """Insert before FastTrack / accept-established so TLS-host & drops actually run."""
    try:
        rows = client.list("ip", "firewall", "filter")
    except MikroTikError:
        return None
    for row in rows:
        action = str(row.get("action") or "")
        if action == "fasttrack-connection":
            return row.get(".id") or None
    for row in rows:
        action = str(row.get("action") or "")
        state = str(row.get("connection-state") or "")
        if action == "accept" and "established" in state:
            return row.get(".id") or None
    return None


def _add_filter(client: MikroTikClient, place_before: str | None, **kwargs: Any) -> None:
    params = dict(kwargs)
    if place_before:
        params["place-before"] = place_before
    client.add("ip", "firewall", "filter", **params)


def _kill_client_connections(client: MikroTikClient, ips: list[str] | str) -> None:
    """
    Best-effort: drop active tracked connections so an open session dies sooner.

    Never raises — listing/removing the connection table on a busy router often
    resets the API socket; the firewall rules themselves are what matter.
    """
    targets = [ips] if isinstance(ips, str) else list(ips or [])
    targets = [t for t in targets if t]
    if not targets:
        return
    try:
        rows = client.list("ip", "firewall", "connection")
    except (MikroTikError, OSError, ConnectionError):
        return

    killed = 0
    # Cap work so we don't hammer RouterOS / drop the API session mid-batch.
    for row in rows:
        if killed >= 40:
            break
        src = str(row.get("src-address") or "")
        orig = str(row.get("orig-src-address") or "")
        if any(src.startswith(ip) or orig.startswith(ip) or f"{ip}/" in src for ip in targets):
            try:
                client.remove("ip", "firewall", "connection", item_id=row[".id"], missing_ok=True)
                killed += 1
            except (MikroTikError, OSError, ConnectionError):
                break


def _ensure_client_ips(
    client: MikroTikClient,
    c_list: str,
    ips: list[str],
    comment: str,
) -> None:
    """Make sure every source IP for the device is in the client address-list."""
    try:
        existing = {
            str(row.get("address") or "")
            for row in client.list("ip", "firewall", "address-list")
            if row.get("list") == c_list
        }
    except MikroTikError:
        existing = set()
    for ip in ips:
        if ip in existing:
            continue
        try:
            client.add(
                "ip",
                "firewall",
                "address-list",
                list=c_list,
                address=ip,
                comment=comment,
            )
        except MikroTikError:
            continue


def list_device_blocks(client: MikroTikClient) -> list[dict[str, Any]]:
    """List per-device block rules managed by NetDetect."""
    try:
        filters = client.list("ip", "firewall", "filter")
    except MikroTikError as exc:
        raise MikroTikError(f"Cannot read firewall filter: {exc}", code="api_error") from exc

    blocks: list[dict[str, Any]] = []
    seen = set()
    for row in filters:
        meta = _parse_comment(row.get("comment") or "")
        if not meta:
            continue
        rid = meta["rule_id"]
        if rid in seen:
            continue
        seen.add(rid)
        mac = _normalize_mac(meta["mac"])
        src_ips = _device_source_ips(client, mac)
        # Prefer hotspot translated IP when present (last non-dhcp often to-address)
        current_ip = src_ips[-1] if src_ips else None
        if len(src_ips) >= 2:
            # Show hotspot IP first when it differs from DHCP
            current_ip = src_ips[-1]
        blocks.append(
            {
                "rule_id": rid,
                "mac_address": mac or meta["mac"],
                "domain": meta["domain"],
                "hostname": meta.get("hostname") or "-",
                "category": meta.get("category") or "Lainnya",
                "filter_id": row.get(".id", ""),
                "current_ip": current_ip,
                "source_ips": src_ips,
                "client_list": _client_list(rid),
                "domain_list": _domain_list(rid),
            }
        )

    blocks.sort(key=lambda b: (b["category"].lower(), b["hostname"], b["domain"]))
    return blocks


def block_domain_for_device(
    client: MikroTikClient,
    domain: str,
    mac_address: str,
    ip_address: str | None = None,
    hostname: str | None = None,
    category: str = "",
) -> dict[str, Any]:
    """
    Block a domain for one device only.

    Uses:
    - client IP address-list
    - FQDN address-list (apex + www + service pack)
    - TLS-host (SNI) rules so CDN hosts like *.googlevideo.com are caught
    - UDP/443 (QUIC) drop so traffic falls back to TCP where SNI is visible
    - filter rules inserted before FastTrack / accept-established
    """
    domain = _normalize_domain(domain)
    mac = _normalize_mac(mac_address)
    if not domain:
        raise MikroTikError("Domain wajib diisi", code="validation")
    if not mac:
        raise MikroTikError("MAC perangkat wajib diisi", code="validation")

    cat = _sanitize_category(category) or _infer_category(domain)
    if not cat:
        raise MikroTikError("Nama kategori wajib diisi", code="validation")

    preferred = (ip_address or "").strip()
    host = (hostname or "-").strip() or "-"

    if host == "-":
        for lease in get_dhcp_leases(client):
            if _normalize_mac(lease.get("mac_address")) == mac:
                host = lease.get("hostname") or lease.get("alias") or "-"
                if not preferred or preferred == "-":
                    preferred = lease.get("address") or ""
                break

    src_ips = _device_source_ips(client, mac, preferred_ip=preferred)
    if not src_ips:
        raise MikroTikError(
            "IP perangkat tidak ditemukan. Pastikan perangkat masih terhubung (DHCP/Hotspot).",
            code="validation",
        )
    # Primary display IP: prefer hotspot translated address when different
    ip = src_ips[-1]

    rid = _rule_id(mac, domain)
    # Rebuild if an older/weaker rule already exists for this mac+domain
    rebuilt = False
    for existing in list_device_blocks(client):
        if existing["rule_id"] == rid:
            _cleanup_rule(client, rid)
            rebuilt = True
            break

    c_list = _client_list(rid)
    d_list = _domain_list(rid)
    comment = _make_comment(rid, mac, domain, host, cat)
    fqdns = _fqdns_for_block(domain, cat)
    tls_patterns = _tls_patterns_for_block(domain, cat)
    place_before = _find_place_before(client)

    # Client IP list — include DHCP + Hotspot to-address (critical on Hotspot routers)
    _ensure_client_ips(client, c_list, src_ips, comment)
    if not any(
        row.get("list") == c_list
        for row in client.list("ip", "firewall", "address-list")
    ):
        raise MikroTikError("Gagal menambah IP perangkat ke address-list", code="api_error")

    # Domain FQDNs → resolved IPs
    for name in fqdns:
        try:
            client.add(
                "ip",
                "firewall",
                "address-list",
                list=d_list,
                address=name,
                comment=comment,
            )
        except MikroTikError:
            # Some FQDNs may fail resolve; continue with the rest
            continue

    try:
        # Collect dst IPs when SNI matches (CDN hosts change often)
        for pattern in tls_patterns:
            try:
                _add_filter(
                    client,
                    place_before,
                    chain="forward",
                    action="add-dst-to-address-list",
                    protocol="tcp",
                    **{
                        "dst-port": "443",
                        "src-address-list": c_list,
                        "tls-host": pattern,
                        "address-list": d_list,
                        "address-list-timeout": "1d",
                        "comment": comment,
                    },
                )
            except MikroTikError:
                continue

        # Drop IP matches (after list is populated / static FQDNs)
        _add_filter(
            client,
            place_before,
            chain="forward",
            action="drop",
            **{
                "src-address-list": c_list,
                "dst-address-list": d_list,
                "comment": comment,
            },
        )

        # Drop QUIC/HTTP3 so TLS-host on TCP can see the name
        _add_filter(
            client,
            place_before,
            chain="forward",
            action="drop",
            protocol="udp",
            **{
                "dst-port": "443",
                "src-address-list": c_list,
                "comment": comment,
            },
        )

        # Direct reject on TLS SNI (immediate, before list fill)
        for pattern in tls_patterns:
            try:
                _add_filter(
                    client,
                    place_before,
                    chain="forward",
                    action="reject",
                    protocol="tcp",
                    **{
                        "dst-port": "443",
                        "src-address-list": c_list,
                        "tls-host": pattern,
                        "reject-with": "tcp-reset",
                        "comment": comment,
                    },
                )
            except MikroTikError:
                continue

        # Raw prerouting drop by dst-address-list (runs even when forward is odd)
        try:
            client.add(
                "ip",
                "firewall",
                "raw",
                chain="prerouting",
                action="drop",
                **{
                    "src-address-list": c_list,
                    "dst-address-list": d_list,
                    "comment": comment,
                },
            )
        except MikroTikError:
            pass
    except MikroTikError as exc:
        _cleanup_rule(client, rid)
        raise MikroTikError(
            f"Gagal membuat firewall rule: {exc}",
            code="api_error",
        ) from exc

    try:
        _kill_client_connections(client, src_ips)
    except (MikroTikError, OSError, ConnectionError):
        # Rules already applied; connection flush is optional.
        pass

    who = host if host and host != "-" else ip
    return {
        "ok": True,
        "already": False,
        "rebuilt": rebuilt,
        "rule_id": rid,
        "domain": domain,
        "domains": fqdns,
        "tls_patterns": tls_patterns,
        "category": cat,
        "mac_address": mac,
        "ip_address": ip,
        "source_ips": src_ips,
        "hostname": host,
        "message": (
            f"{'Diperbarui · ' if rebuilt else ''}"
            f"{domain} diblokir untuk {who}. Tutup app/tab lalu buka lagi."
        ),
    }


def unblock_domain_for_device(client: MikroTikClient, rule_id: str) -> dict[str, Any]:
    """Remove a per-device block rule and its address-lists."""
    rid = (rule_id or "").strip()
    if not rid:
        raise MikroTikError("rule_id wajib", code="validation")
    _cleanup_rule(client, rid)
    return {"ok": True, "rule_id": rid, "message": "Blokir perangkat berhasil dibuka."}


def _sync_client_ip(
    client: MikroTikClient,
    rid: str,
    ip: str,
    mac: str,
    domain: str,
    hostname: str,
    category: str = "",
) -> None:
    """Refresh client address-list entries (DHCP + Hotspot to-address)."""
    c_list = _client_list(rid)
    comment = _make_comment(rid, mac, domain, hostname, category)
    ips = _device_source_ips(client, mac, preferred_ip=ip)
    if not ips and ip:
        ips = [ip]
    _ensure_client_ips(client, c_list, ips, comment)


def _cleanup_rule(client: MikroTikClient, rid: str) -> None:
    c_list = _client_list(rid)
    d_list = _domain_list(rid)
    marker = f"{COMMENT_PREFIX}{rid}|"

    for path in (
        ("ip", "firewall", "filter"),
        ("ip", "firewall", "raw"),
        ("ip", "firewall", "mangle"),
    ):
        try:
            for row in client.list(*path):
                comment = row.get("comment") or ""
                if comment.startswith(marker) or (
                    row.get("src-address-list") == c_list
                    and row.get("dst-address-list") == d_list
                ):
                    client.remove(*path, item_id=row[".id"], missing_ok=True)
        except MikroTikError:
            pass

    try:
        for row in client.list("ip", "firewall", "address-list"):
            if row.get("list") in (c_list, d_list) or (row.get("comment") or "").startswith(marker):
                client.remove(
                    "ip", "firewall", "address-list", item_id=row[".id"], missing_ok=True
                )
    except MikroTikError:
        pass

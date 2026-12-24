"""Per-device domain blocking via MikroTik address-list + firewall filter."""

from __future__ import annotations

import hashlib
import re
from typing import Any

from .client import MikroTikClient, MikroTikError
from .services import _normalize_domain, _normalize_mac, get_dhcp_leases

COMMENT_PREFIX = "nd-pd|"


def _rule_id(mac: str, domain: str) -> str:
    key = f"{_normalize_mac(mac)}|{_normalize_domain(domain)}"
    return hashlib.sha1(key.encode()).hexdigest()[:10]


def _client_list(rid: str) -> str:
    return f"ndc{rid}"


def _domain_list(rid: str) -> str:
    return f"ndd{rid}"


def _make_comment(rid: str, mac: str, domain: str, hostname: str = "") -> str:
    host = (hostname or "-").replace("|", "/")[:40]
    return f"{COMMENT_PREFIX}{rid}|{mac}|{domain}|{host}"


def _parse_comment(comment: str) -> dict[str, str] | None:
    if not (comment or "").startswith(COMMENT_PREFIX):
        return None
    parts = comment.split("|")
    # nd-pd | rid | mac | domain | host
    if len(parts) < 4:
        return None
    return {
        "rule_id": parts[1],
        "mac": parts[2],
        "domain": parts[3],
        "hostname": parts[4] if len(parts) > 4 else "-",
    }


def list_device_blocks(client: MikroTikClient) -> list[dict[str, Any]]:
    """List per-device block rules managed by NetDetect."""
    try:
        filters = client.list("ip", "firewall", "filter")
    except MikroTikError as exc:
        raise MikroTikError(f"Cannot read firewall filter: {exc}", code="api_error") from exc

    # Current IP by MAC from DHCP
    ip_by_mac = {}
    try:
        for lease in get_dhcp_leases(client):
            mac = _normalize_mac(lease.get("mac_address"))
            if mac and lease.get("address") and lease["address"] != "-":
                ip_by_mac[mac] = lease["address"]
    except MikroTikError:
        pass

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
        current_ip = ip_by_mac.get(mac)
        blocks.append(
            {
                "rule_id": rid,
                "mac_address": mac or meta["mac"],
                "domain": meta["domain"],
                "hostname": meta.get("hostname") or "-",
                "filter_id": row.get(".id", ""),
                "current_ip": current_ip,
                "client_list": _client_list(rid),
                "domain_list": _domain_list(rid),
            }
        )

    blocks.sort(key=lambda b: (b["hostname"], b["domain"]))
    return blocks


def block_domain_for_device(
    client: MikroTikClient,
    domain: str,
    mac_address: str,
    ip_address: str | None = None,
    hostname: str | None = None,
) -> dict[str, Any]:
    """
    Block a domain for one device only.

    Uses address-lists (client IP + domain FQDN) and a forward drop filter rule.
    Other devices on the network are unaffected.
    """
    domain = _normalize_domain(domain)
    mac = _normalize_mac(mac_address)
    if not domain:
        raise MikroTikError("Domain wajib diisi", code="validation")
    if not mac:
        raise MikroTikError("MAC perangkat wajib diisi", code="validation")

    ip = (ip_address or "").strip()
    host = (hostname or "-").strip() or "-"

    if not ip or ip == "-":
        for lease in get_dhcp_leases(client):
            if _normalize_mac(lease.get("mac_address")) == mac:
                ip = lease.get("address") or ""
                if host == "-":
                    host = lease.get("hostname") or "-"
                break
    if not ip or not re.match(r"^\d{1,3}(\.\d{1,3}){3}$", ip):
        raise MikroTikError(
            "IP perangkat tidak ditemukan. Pastikan perangkat masih terhubung (DHCP).",
            code="validation",
        )

    rid = _rule_id(mac, domain)
    # Already exists?
    for existing in list_device_blocks(client):
        if existing["rule_id"] == rid:
            _sync_client_ip(client, rid, ip, mac, domain, host)
            return {
                "ok": True,
                "already": True,
                "rule_id": rid,
                "domain": domain,
                "mac_address": mac,
                "ip_address": ip,
                "message": f"Sudah ada: {domain} untuk {host} ({ip})",
            }

    c_list = _client_list(rid)
    d_list = _domain_list(rid)
    comment = _make_comment(rid, mac, domain, host)

    # Client IP list
    client.add(
        "ip",
        "firewall",
        "address-list",
        list=c_list,
        address=ip,
        comment=comment,
    )

    # Domain FQDNs (MikroTik resolves these to IPs periodically)
    domains = [domain]
    if not domain.startswith("www."):
        domains.append(f"www.{domain}")
    for name in domains:
        try:
            client.add(
                "ip",
                "firewall",
                "address-list",
                list=d_list,
                address=name,
                comment=comment,
            )
        except MikroTikError as exc:
            # Cleanup partial on failure
            _cleanup_rule(client, rid)
            raise MikroTikError(
                f"Gagal menambah domain ke address-list ({name}): {exc}",
                code="api_error",
            ) from exc

    # Drop traffic from this client to those domain IPs
    try:
        client.add(
            "ip",
            "firewall",
            "filter",
            chain="forward",
            action="drop",
            **{"src-address-list": c_list, "dst-address-list": d_list, "comment": comment},
        )
    except MikroTikError as exc:
        _cleanup_rule(client, rid)
        raise MikroTikError(f"Gagal membuat firewall rule: {exc}", code="api_error") from exc

    return {
        "ok": True,
        "already": False,
        "rule_id": rid,
        "domain": domain,
        "mac_address": mac,
        "ip_address": ip,
        "hostname": host,
        "message": f"Diblokir khusus: {domain} hanya untuk {host} ({ip})",
    }


def unblock_domain_for_device(client: MikroTikClient, rule_id: str) -> dict[str, Any]:
    """Remove a per-device block rule and its address-lists."""
    rid = (rule_id or "").strip()
    if not rid:
        raise MikroTikError("rule_id wajib", code="validation")
    _cleanup_rule(client, rid)
    return {"ok": True, "rule_id": rid, "message": f"Aturan per-perangkat {rid} dihapus"}


def _sync_client_ip(
    client: MikroTikClient,
    rid: str,
    ip: str,
    mac: str,
    domain: str,
    hostname: str,
) -> None:
    """Refresh client address-list entry to current DHCP IP."""
    c_list = _client_list(rid)
    comment = _make_comment(rid, mac, domain, hostname)
    try:
        rows = client.list("ip", "firewall", "address-list")
    except MikroTikError:
        return
    for row in rows:
        if row.get("list") != c_list:
            continue
        if row.get("address") == ip:
            return
        # replace stale IP
        try:
            client.remove("ip", "firewall", "address-list", item_id=row[".id"])
        except MikroTikError:
            pass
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
        pass


def _cleanup_rule(client: MikroTikClient, rid: str) -> None:
    c_list = _client_list(rid)
    d_list = _domain_list(rid)
    marker = f"{COMMENT_PREFIX}{rid}|"

    try:
        for row in client.list("ip", "firewall", "filter"):
            comment = row.get("comment") or ""
            if comment.startswith(marker) or (
                row.get("src-address-list") == c_list and row.get("dst-address-list") == d_list
            ):
                client.remove("ip", "firewall", "filter", item_id=row[".id"])
    except MikroTikError:
        pass

    try:
        for row in client.list("ip", "firewall", "address-list"):
            if row.get("list") in (c_list, d_list) or (row.get("comment") or "").startswith(marker):
                client.remove("ip", "firewall", "address-list", item_id=row[".id"])
    except MikroTikError:
        pass

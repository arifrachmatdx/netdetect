"""Main monitoring dashboard routes."""

from __future__ import annotations

from flask import Blueprint, jsonify, render_template, request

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
from .helpers import open_session, require_connection, require_connection_api

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/dashboard")


@dashboard_bp.route("/")
@require_connection
def index():
    return render_template("dashboard.html")


@dashboard_bp.route("/api/leases")
@require_connection_api
def api_leases():
    try:
        from app.aliases import enrich_lease, load_aliases

        with open_session() as client:
            leases = get_dhcp_leases(client)
        aliases = load_aliases()
        leases = [enrich_lease(l, aliases) for l in leases]
        return jsonify({"ok": True, "leases": leases, "count": len(leases), "aliases": aliases})
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/aliases", methods=["GET"])
@require_connection_api
def api_aliases_get():
    from app.aliases import load_aliases

    return jsonify({"ok": True, "aliases": load_aliases()})


@dashboard_bp.route("/api/aliases", methods=["POST"])
@require_connection_api
def api_aliases_set():
    from app.aliases import set_alias

    data = request.get_json(silent=True) or request.form
    mac = (data.get("mac_address") or data.get("mac") or "").strip()
    name = (data.get("alias") or data.get("name") or "").strip()
    if not mac:
        return jsonify({"ok": False, "error": "MAC wajib"}), 400
    try:
        aliases = set_alias(mac, name)
        return jsonify({"ok": True, "aliases": aliases, "mac_address": mac, "alias": name or None})
    except ValueError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400


@dashboard_bp.route("/api/dns-cache")
@require_connection_api
def api_dns_cache():
    try:
        limit = int(request.args.get("limit", 40))
    except ValueError:
        limit = 40
    limit = max(1, min(limit, 100))
    try:
        with open_session() as client:
            entries = get_dns_cache(client, limit=limit)
            blocked = {b["name"].lower() for b in get_blocked_domains(client)}
        for entry in entries:
            entry["blocked"] = entry["name"].lower() in blocked or any(
                entry["name"].lower().endswith("." + b) for b in blocked
            )
        return jsonify({"ok": True, "entries": entries, "count": len(entries)})
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/blocked")
@require_connection_api
def api_blocked():
    try:
        with open_session() as client:
            blocked = get_blocked_domains(client)
        return jsonify({"ok": True, "blocked": blocked, "count": len(blocked)})
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/block", methods=["POST"])
@require_connection_api
def api_block():
    data = request.get_json(silent=True) or request.form
    domain = (data.get("domain") or "").strip()
    if not domain:
        return jsonify({"ok": False, "error": "Domain is required"}), 400
    try:
        with open_session() as client:
            result = block_domain(client, domain)
        return jsonify(result)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/unblock", methods=["POST"])
@require_connection_api
def api_unblock():
    data = request.get_json(silent=True) or request.form
    domain = (data.get("domain") or "").strip() or None
    item_id = (data.get("id") or "").strip() or None
    if not domain and not item_id:
        return jsonify({"ok": False, "error": "Domain or id is required"}), 400
    try:
        with open_session() as client:
            result = unblock_domain(client, domain=domain, item_id=item_id)
        return jsonify(result)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/device-blocks")
@require_connection_api
def api_device_blocks():
    try:
        with open_session() as client:
            blocks = list_device_blocks(client)
        return jsonify({"ok": True, "blocks": blocks, "count": len(blocks)})
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/device-block", methods=["POST"])
@require_connection_api
def api_device_block():
    data = request.get_json(silent=True) or request.form
    domain = (data.get("domain") or "").strip()
    mac = (data.get("mac_address") or data.get("mac") or "").strip()
    ip = (data.get("ip_address") or data.get("ip") or "").strip() or None
    hostname = (data.get("hostname") or "").strip() or None
    if not domain or not mac:
        return jsonify({"ok": False, "error": "Domain dan perangkat (MAC) wajib"}), 400
    try:
        with open_session() as client:
            result = block_domain_for_device(
                client,
                domain=domain,
                mac_address=mac,
                ip_address=ip,
                hostname=hostname,
            )
        return jsonify(result)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/device-unblock", methods=["POST"])
@require_connection_api
def api_device_unblock():
    data = request.get_json(silent=True) or request.form
    rule_id = (data.get("rule_id") or data.get("id") or "").strip()
    if not rule_id:
        return jsonify({"ok": False, "error": "rule_id wajib"}), 400
    try:
        with open_session() as client:
            result = unblock_domain_for_device(client, rule_id)
        return jsonify(result)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/block-readiness")
@require_connection_api
def api_block_readiness():
    try:
        with open_session() as client:
            readiness = get_block_readiness(client)
        return jsonify({"ok": True, "readiness": readiness})
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/fix-block-readiness", methods=["POST"])
@require_connection_api
def api_fix_block_readiness():
    try:
        with open_session() as client:
            result = fix_block_readiness(client)
        return jsonify(result)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/test-block", methods=["POST"])
@require_connection_api
def api_test_block():
    data = request.get_json(silent=True) or request.form
    domain = (data.get("domain") or "").strip()
    if not domain:
        return jsonify({"ok": False, "error": "Domain is required"}), 400
    try:
        with open_session() as client:
            result = test_domain_resolution(client, domain)
        return jsonify(result)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/hotspot")
@require_connection_api
def api_hotspot():
    try:
        with open_session() as client:
            status = get_hotspot_status(client)
        return jsonify(status)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@dashboard_bp.route("/api/hotspot/force-relogin", methods=["POST"])
@require_connection_api
def api_hotspot_force_relogin():
    data = request.get_json(silent=True) or request.form or {}
    macs = data.get("mac_addresses") or data.get("macs") or None
    if isinstance(macs, str):
        macs = [macs]
    if macs is not None:
        macs = [str(m).strip() for m in macs if str(m).strip()]
    try:
        with open_session() as client:
            result = force_hotspot_relogin(
                client,
                clear_cookies=True,
                mac_addresses=macs,
            )
        return jsonify(result)
    except MikroTikError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500

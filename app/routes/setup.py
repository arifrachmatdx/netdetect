"""Setup / Connection & Health Check routes."""

from __future__ import annotations

from flask import Blueprint, jsonify, redirect, render_template, request, session, url_for

from app.config import Config
from app.mikrotik.client import MikroTikClient, MikroTikError
from app.mikrotik.diagnostics import run_diagnostics
from .helpers import clear_credentials, save_credentials

setup_bp = Blueprint("setup", __name__)


@setup_bp.route("/")
def index():
    """Initial connection form. Redirect to dashboard if already ready."""
    if session.get("ready") and session.get("mikrotik"):
        return redirect(url_for("dashboard.index"))
    creds = session.get("mikrotik") or {}
    return render_template(
        "setup.html",
        defaults={
            "host": creds.get("host", ""),
            "port": creds.get("port", Config.DEFAULT_API_PORT),
            "username": creds.get("username", "admin"),
        },
    )


@setup_bp.route("/api/test-connection", methods=["POST"])
def test_connection():
    """
    Test TCP reachability + RouterOS API auth, then run diagnostic checks.
    Does NOT mark the session as ready until user confirms Continue.
    """
    data = request.get_json(silent=True) or request.form
    host = (data.get("host") or "").strip()
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    try:
        port = int(data.get("port") or Config.DEFAULT_API_PORT)
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "Port must be a number"}), 400

    if not host or not username:
        return jsonify({"ok": False, "error": "Host and username are required"}), 400

    client = MikroTikClient(
        host=host,
        username=username,
        password=password,
        port=port,
        timeout=Config.CONNECTION_TIMEOUT,
    )

    # 1) Reachability
    ping = client.ping_host()
    if not ping["ok"]:
        return jsonify(
            {
                "ok": False,
                "stage": "ping",
                "error": ping["message"],
                "ping": ping,
            }
        ), 400

    # 2) Auth
    try:
        client.connect()
    except MikroTikError as exc:
        return jsonify(
            {
                "ok": False,
                "stage": "auth",
                "error": str(exc),
                "ping": ping,
            }
        ), 401

    # 3) Diagnostics
    try:
        diagnostics = run_diagnostics(client)
    except MikroTikError as exc:
        client.disconnect()
        return jsonify(
            {
                "ok": False,
                "stage": "diagnostics",
                "error": str(exc),
                "ping": ping,
            }
        ), 500
    finally:
        client.disconnect()

    # Stash provisional credentials + diagnostics; ready flag set on /continue
    session["pending_mikrotik"] = {
        "host": host,
        "port": port,
        "username": username,
        "password": password,
    }
    session["diagnostics"] = diagnostics

    return jsonify(
        {
            "ok": True,
            "stage": "diagnostics",
            "ping": ping,
            "auth": {"ok": True, "message": "Authenticated successfully"},
            "diagnostics": diagnostics,
            "can_continue": True,
        }
    )


@setup_bp.route("/api/continue", methods=["POST"])
def continue_to_dashboard():
    """Promote pending credentials to active session after diagnostics review."""
    pending = session.pop("pending_mikrotik", None)
    diagnostics = session.get("diagnostics") or {}
    if not pending:
        return jsonify({"ok": False, "error": "Run Test Connection first"}), 400

    save_credentials(
        host=pending["host"],
        port=pending["port"],
        username=pending["username"],
        password=pending["password"],
        meta={
            "identity": diagnostics.get("identity"),
            "version": diagnostics.get("version"),
        },
    )
    return jsonify({"ok": True, "redirect": url_for("dashboard.index")})


@setup_bp.route("/disconnect", methods=["POST", "GET"])
def disconnect():
    clear_credentials()
    session.pop("pending_mikrotik", None)
    session.pop("diagnostics", None)
    return redirect(url_for("setup.index"))

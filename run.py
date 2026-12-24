#!/usr/bin/env python3
"""Entry point for NetDetect MikroTik monitoring dashboard."""

from app import create_app

app = create_app()

if __name__ == "__main__":
    # Port 5050 — hindari konflik dengan AirPlay Receiver (macOS sering pakai 5000)
    app.run(host="0.0.0.0", port=5050, debug=True)

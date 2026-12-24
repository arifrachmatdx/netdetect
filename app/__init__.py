"""Flask application factory."""

from flask import Flask

from .config import Config


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    from .routes.setup import setup_bp
    from .routes.dashboard import dashboard_bp

    app.register_blueprint(setup_bp)
    app.register_blueprint(dashboard_bp)

    @app.context_processor
    def inject_globals():
        from flask import session

        return {
            "connected": bool(session.get("mikrotik")),
            "mikrotik_info": session.get("mikrotik") or {},
        }

    return app

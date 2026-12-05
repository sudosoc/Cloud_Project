"""Security Awareness Quiz Portal: REST API."""
import os
import socket
from datetime import timedelta

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

from . import admin, auth, db, doctor, student
from .common import ApiError


def create_app():
    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=os.environ["SECRET_KEY"],
        SESSION_COOKIE_NAME="quiz_session",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Strict",
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        MAX_CONTENT_LENGTH=512 * 1024,
    )
    app.teardown_appcontext(db.close)
    for module in (auth, admin, doctor, student):
        app.register_blueprint(module.bp)

    @app.get("/api/health")
    def health():
        try:
            db.one("SELECT 1")
        except Exception:
            return jsonify(status="error", database="unreachable"), 503
        return jsonify(status="ok", served_by=socket.gethostname())

    @app.before_request
    def json_only():
        # Browsers cannot send cross-site JSON without permission, which blocks forged requests.
        if request.method in ("POST", "PUT", "PATCH", "DELETE") and not request.is_json:
            return jsonify(error="json_required"), 415

    @app.after_request
    def no_store(response):
        # Commit before the reply leaves, so the next request sees the change.
        db.close(None if response.status_code < 400 else True)
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.errorhandler(ApiError)
    def api_error(error):
        return jsonify(error=error.code), error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.name.lower().replace(" ", "_")), error.code

    @app.errorhandler(Exception)
    def unexpected(error):
        app.logger.exception("Unhandled error")
        db.close(error)
        return jsonify(error="server_error"), 500

    return app

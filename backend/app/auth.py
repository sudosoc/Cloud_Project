"""Sign in, sign out and password change."""
from flask import Blueprint, g, jsonify, session
from werkzeug.security import check_password_hash, generate_password_hash

from . import db
from .common import ApiError, body, password, require, text

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

# Checked when the username does not exist, so both failures take the same time.
_DUMMY_HASH = generate_password_hash("not-a-real-password")


@bp.post("/login")
def login():
    data = body()
    username = text(data, "username", 50).lower()
    given = data.get("password")
    if not isinstance(given, str) or len(given) > 128:
        raise ApiError("bad_credentials", 401)
    user = db.one(
        "SELECT id, username, full_name, role, password_hash FROM users "
        "WHERE username = %s AND active",
        (username,),
    )
    valid = check_password_hash(user["password_hash"] if user else _DUMMY_HASH, given)
    if not user or not valid:
        raise ApiError("bad_credentials", 401)
    session.clear()
    session.permanent = True
    session["uid"] = user["id"]
    del user["password_hash"]
    return jsonify(user)


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@bp.get("/me")
@require()
def me():
    return jsonify(g.user)


@bp.post("/password")
@require()
def change_password():
    data = body()
    new = password(data, "new_password")
    row = db.one("SELECT password_hash FROM users WHERE id = %s", (g.user["id"],))
    old = data.get("old_password")
    if not isinstance(old, str) or not check_password_hash(row["password_hash"], old):
        raise ApiError("wrong_password")
    db.execute(
        "UPDATE users SET password_hash = %s WHERE id = %s",
        (generate_password_hash(new), g.user["id"]),
    )
    return jsonify(ok=True)

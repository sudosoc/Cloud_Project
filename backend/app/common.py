"""Helpers shared by all API modules."""
from functools import wraps

from flask import g, request, session

from . import db


class ApiError(Exception):
    def __init__(self, code, status=400):
        super().__init__(code)
        self.code = code
        self.status = status


def current_user():
    user_id = session.get("uid")
    if not user_id:
        return None
    return db.one(
        "SELECT id, username, full_name, role FROM users WHERE id = %s AND active",
        (user_id,),
    )


def require(*roles):
    """Allow the request only for a signed-in user with one of the given roles."""
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            user = current_user()
            if user is None:
                raise ApiError("not_signed_in", 401)
            if roles and user["role"] not in roles:
                raise ApiError("forbidden", 403)
            g.user = user
            return view(*args, **kwargs)
        return wrapper
    return decorator


def log(action, detail="", user_id=None):
    """Record an event for the administrator's activity page."""
    if user_id is None:
        user_id = g.user["id"] if "user" in g else None
    db.execute("INSERT INTO activity (user_id, action, detail) VALUES (%s, %s, %s)",
               (user_id, action, detail[:200]))


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("invalid_json")
    return data


def text(data, key, max_len=200, required=True):
    value = data.get(key, "")
    if not isinstance(value, str):
        raise ApiError(f"invalid_{key}")
    value = value.strip()
    if (required and not value) or len(value) > max_len:
        raise ApiError(f"invalid_{key}")
    return value


def integer(data, key, low, high):
    value = data.get(key)
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise ApiError(f"invalid_{key}")
    return value


def password(data, key="password"):
    value = data.get(key)
    if not isinstance(value, str) or not 8 <= len(value) <= 128:
        raise ApiError("weak_password")
    return value


def iso(row, *keys):
    """Turn timestamp columns into ISO 8601 strings."""
    for key in keys:
        if row.get(key) is not None:
            row[key] = row[key].isoformat()
    return row

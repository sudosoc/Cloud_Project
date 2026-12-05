"""Administration: accounts, courses and enrollments."""
import re

from flask import Blueprint, g, jsonify
from psycopg import errors
from werkzeug.security import generate_password_hash

from . import db
from .common import ApiError, body, integer, iso, password, require, text

bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@bp.get("/stats")
@require("admin")
def stats():
    return jsonify(db.one(
        """SELECT
             (SELECT count(*) FROM users WHERE role = 'student') AS students,
             (SELECT count(*) FROM users WHERE role = 'doctor')  AS doctors,
             (SELECT count(*) FROM courses)                      AS courses,
             (SELECT count(*) FROM quizzes)                      AS quizzes,
             (SELECT count(*) FROM attempts WHERE submitted_at IS NOT NULL) AS attempts"""
    ))


@bp.get("/users")
@require("admin")
def list_users():
    rows = db.query(
        "SELECT id, username, full_name, role, active, created_at FROM users "
        "ORDER BY role, full_name"
    )
    return jsonify([iso(r, "created_at") for r in rows])


@bp.post("/users")
@require("admin")
def create_user():
    data = body()
    username = text(data, "username", 50).lower()
    if not re.fullmatch(r"[a-z0-9._-]{3,50}", username):
        raise ApiError("invalid_username")
    role = data.get("role")
    if role not in ("admin", "doctor", "student"):
        raise ApiError("invalid_role")
    try:
        row = db.one(
            "INSERT INTO users (username, full_name, role, password_hash) "
            "VALUES (%s, %s, %s, %s) RETURNING id",
            (username, text(data, "full_name", 100), role,
             generate_password_hash(password(data))),
        )
    except errors.UniqueViolation:
        db.conn().rollback()
        raise ApiError("username_taken", 409)
    return jsonify(row), 201


@bp.patch("/users/<int:user_id>")
@require("admin")
def update_user(user_id):
    data = body()
    if not db.one("SELECT id FROM users WHERE id = %s", (user_id,)):
        raise ApiError("not_found", 404)
    if "active" in data:
        if not isinstance(data["active"], bool):
            raise ApiError("invalid_active")
        if user_id == g.user["id"] and not data["active"]:
            raise ApiError("cannot_disable_self")
        db.execute("UPDATE users SET active = %s WHERE id = %s", (data["active"], user_id))
    if "full_name" in data:
        db.execute("UPDATE users SET full_name = %s WHERE id = %s",
                   (text(data, "full_name", 100), user_id))
    if "password" in data:
        db.execute("UPDATE users SET password_hash = %s WHERE id = %s",
                   (generate_password_hash(password(data)), user_id))
    return jsonify(ok=True)


@bp.get("/courses")
@require("admin")
def list_courses():
    return jsonify(db.query(
        """SELECT c.id, c.code, c.name, c.doctor_id, u.full_name AS doctor_name,
                  (SELECT count(*) FROM enrollments e WHERE e.course_id = c.id) AS students
           FROM courses c JOIN users u ON u.id = c.doctor_id
           ORDER BY c.code"""
    ))


def _course_fields(data):
    code = text(data, "code", 20).upper()
    name = text(data, "name", 120)
    doctor_id = integer(data, "doctor_id", 1, 2**31 - 1)
    if not db.one("SELECT id FROM users WHERE id = %s AND role = 'doctor'", (doctor_id,)):
        raise ApiError("invalid_doctor_id")
    return code, name, doctor_id


@bp.post("/courses")
@require("admin")
def create_course():
    fields = _course_fields(body())
    try:
        row = db.one(
            "INSERT INTO courses (code, name, doctor_id) VALUES (%s, %s, %s) RETURNING id",
            fields,
        )
    except errors.UniqueViolation:
        db.conn().rollback()
        raise ApiError("code_taken", 409)
    return jsonify(row), 201


@bp.put("/courses/<int:course_id>")
@require("admin")
def update_course(course_id):
    fields = _course_fields(body())
    try:
        changed = db.execute(
            "UPDATE courses SET code = %s, name = %s, doctor_id = %s WHERE id = %s",
            (*fields, course_id),
        )
    except errors.UniqueViolation:
        db.conn().rollback()
        raise ApiError("code_taken", 409)
    if not changed:
        raise ApiError("not_found", 404)
    return jsonify(ok=True)


@bp.get("/courses/<int:course_id>/students")
@require("admin")
def course_students(course_id):
    return jsonify(db.query(
        """SELECT u.id, u.username, u.full_name,
                  (e.student_id IS NOT NULL) AS enrolled
           FROM users u
           LEFT JOIN enrollments e ON e.student_id = u.id AND e.course_id = %s
           WHERE u.role = 'student' AND u.active
           ORDER BY u.full_name""",
        (course_id,),
    ))


@bp.put("/courses/<int:course_id>/students")
@require("admin")
def set_course_students(course_id):
    ids = body().get("student_ids")
    if not isinstance(ids, list) or not all(type(i) is int for i in ids):
        raise ApiError("invalid_student_ids")
    if not db.one("SELECT id FROM courses WHERE id = %s", (course_id,)):
        raise ApiError("not_found", 404)
    db.execute("DELETE FROM enrollments WHERE course_id = %s", (course_id,))
    db.execute(
        "INSERT INTO enrollments (course_id, student_id) "
        "SELECT %s, id FROM users WHERE role = 'student' AND id = ANY(%s)",
        (course_id, ids),
    )
    return jsonify(ok=True)

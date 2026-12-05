"""Administration: overview, accounts, courses, enrollments and activity."""
import re

from flask import Blueprint, g, jsonify
from psycopg import errors
from werkzeug.security import generate_password_hash

from . import db, grading
from .common import ApiError, body, integer, iso, log, password, require, text

bp = Blueprint("admin", __name__, url_prefix="/api/admin")

ROLES = ("admin", "doctor", "student")


@bp.get("/stats")
@require("admin")
def stats():
    grading.finalize_expired()
    totals = db.one(
        """SELECT
             (SELECT count(*) FROM users WHERE role = 'student') AS students,
             (SELECT count(*) FROM users WHERE role = 'doctor')  AS doctors,
             (SELECT count(*) FROM courses)                      AS courses,
             (SELECT count(*) FROM quizzes)                      AS quizzes,
             (SELECT count(*) FROM quizzes WHERE published AND now() >= starts_at
                                             AND now() < ends_at) AS open_now,
             (SELECT count(*) FROM attempts WHERE submitted_at IS NOT NULL) AS attempts,
             (SELECT round(avg(100.0 * score / NULLIF(max_score, 0)))::int
                FROM attempts WHERE submitted_at IS NOT NULL)    AS average,
             (SELECT round(100.0 * count(*) FILTER (
                        WHERE 100.0 * a.score >= z.pass_percent * a.max_score)
                      / NULLIF(count(*), 0))::int
                FROM attempts a JOIN quizzes z ON z.id = a.quiz_id
                WHERE a.submitted_at IS NOT NULL)                AS pass_rate"""
    )
    courses = db.query(
        """SELECT c.id, c.code, c.name, u.full_name AS doctor_name,
                  (SELECT count(*) FROM enrollments e WHERE e.course_id = c.id) AS students,
                  (SELECT count(*) FROM quizzes z WHERE z.course_id = c.id)     AS quizzes,
                  (SELECT round(avg(100.0 * a.score / NULLIF(a.max_score, 0)))::int
                     FROM attempts a JOIN quizzes z ON z.id = a.quiz_id
                     WHERE z.course_id = c.id AND a.submitted_at IS NOT NULL)   AS average
           FROM courses c JOIN users u ON u.id = c.doctor_id ORDER BY c.code"""
    )
    recent = db.query(
        """SELECT a.id, u.full_name, z.title, c.code AS course_code,
                  a.score, a.max_score, a.submitted_at
           FROM attempts a
           JOIN users u ON u.id = a.student_id
           JOIN quizzes z ON z.id = a.quiz_id
           JOIN courses c ON c.id = z.course_id
           WHERE a.submitted_at IS NOT NULL
           ORDER BY a.submitted_at DESC LIMIT 8"""
    )
    return jsonify(totals=totals, courses=courses,
                   recent=[iso(r, "submitted_at") for r in recent])


@bp.get("/activity")
@require("admin")
def activity():
    rows = db.query(
        """SELECT l.id, l.action, l.detail, l.created_at, u.full_name, u.username
           FROM activity l LEFT JOIN users u ON u.id = l.user_id
           ORDER BY l.id DESC LIMIT 200"""
    )
    return jsonify([iso(r, "created_at") for r in rows])


@bp.get("/users")
@require("admin")
def list_users():
    rows = db.query(
        "SELECT id, username, full_name, role, active, email, department, created_at, "
        "last_login_at FROM users ORDER BY role, full_name"
    )
    return jsonify([iso(r, "created_at", "last_login_at") for r in rows])


def _new_user(data):
    username = text(data, "username", 50).lower()
    if not re.fullmatch(r"[a-z0-9._-]{3,50}", username):
        raise ApiError("invalid_username")
    role = data.get("role")
    if role not in ROLES:
        raise ApiError("invalid_role")
    try:
        row = db.one(
            "INSERT INTO users (username, full_name, role, password_hash, email, department) "
            "VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
            (username, text(data, "full_name", 100), role,
             generate_password_hash(password(data)),
             text(data, "email", 120, False), text(data, "department", 100, False)),
        )
    except errors.UniqueViolation:
        raise ApiError("username_taken", 409)
    log("user_created", f"{username} ({role})")
    return row


@bp.post("/users")
@require("admin")
def create_user():
    return jsonify(_new_user(body())), 201


@bp.post("/users/bulk")
@require("admin")
def create_users():
    """Create many accounts at once. Nothing is saved if any row is wrong."""
    rows = body().get("users")
    if not isinstance(rows, list) or not 1 <= len(rows) <= 200:
        raise ApiError("invalid_users")
    if not all(isinstance(r, dict) for r in rows):
        raise ApiError("invalid_users")
    for row in rows:
        _new_user(row)
    return jsonify(created=len(rows)), 201


def _user(user_id):
    row = db.one(
        "SELECT id, username, full_name, role, active, email, phone, department, bio, "
        "created_at, last_login_at FROM users WHERE id = %s", (user_id,))
    if not row:
        raise ApiError("not_found", 404)
    return row


@bp.get("/users/<int:user_id>")
@require("admin")
def user_detail(user_id):
    user = _user(user_id)
    if user["role"] == "doctor":
        courses = db.query(
            "SELECT id, code, name, TRUE AS linked FROM courses WHERE doctor_id = %s "
            "ORDER BY code", (user_id,))
    else:
        courses = db.query(
            """SELECT c.id, c.code, c.name, (e.student_id IS NOT NULL) AS linked
               FROM courses c LEFT JOIN enrollments e
                    ON e.course_id = c.id AND e.student_id = %s ORDER BY c.code""", (user_id,))
    attempts = db.query(
        """SELECT a.id, z.title, c.code AS course_code, a.score, a.max_score, a.submitted_at
           FROM attempts a JOIN quizzes z ON z.id = a.quiz_id
           JOIN courses c ON c.id = z.course_id
           WHERE a.student_id = %s AND a.submitted_at IS NOT NULL
           ORDER BY a.submitted_at DESC""", (user_id,))
    return jsonify(user=iso(user, "created_at", "last_login_at"), courses=courses,
                   attempts=[iso(a, "submitted_at") for a in attempts])


@bp.patch("/users/<int:user_id>")
@require("admin")
def update_user(user_id):
    data = body()
    user = _user(user_id)
    if "active" in data:
        if not isinstance(data["active"], bool):
            raise ApiError("invalid_active")
        if user_id == g.user["id"] and not data["active"]:
            raise ApiError("cannot_disable_self")
        db.execute("UPDATE users SET active = %s WHERE id = %s", (data["active"], user_id))
    for key, limit, needed in (("full_name", 100, True), ("email", 120, False),
                               ("phone", 30, False), ("department", 100, False)):
        if key in data:
            # The column name comes from the fixed list above, never from the request.
            db.execute(f"UPDATE users SET {key} = %s WHERE id = %s",
                       (text(data, key, limit, needed), user_id))
    if "password" in data:
        db.execute("UPDATE users SET password_hash = %s WHERE id = %s",
                   (generate_password_hash(password(data)), user_id))
    log("user_updated", f"{user['username']}: {', '.join(sorted(data))}")
    return jsonify(ok=True)


@bp.delete("/users/<int:user_id>")
@require("admin")
def delete_user(user_id):
    user = _user(user_id)
    if user_id == g.user["id"]:
        raise ApiError("cannot_delete_self")
    if db.one("SELECT 1 FROM courses WHERE doctor_id = %s", (user_id,)):
        raise ApiError("doctor_has_courses", 409)
    db.execute("DELETE FROM users WHERE id = %s", (user_id,))
    log("user_deleted", user["username"])
    return jsonify(ok=True)


@bp.put("/users/<int:user_id>/courses")
@require("admin")
def set_user_courses(user_id):
    if _user(user_id)["role"] != "student":
        raise ApiError("invalid_role")
    ids = body().get("course_ids")
    if not isinstance(ids, list) or not all(type(i) is int for i in ids):
        raise ApiError("invalid_course_ids")
    db.execute("DELETE FROM enrollments WHERE student_id = %s", (user_id,))
    db.execute("INSERT INTO enrollments (course_id, student_id) "
               "SELECT id, %s FROM courses WHERE id = ANY(%s)", (user_id, ids))
    log("enrollment_changed", f"student #{user_id}")
    return jsonify(ok=True)


@bp.get("/courses")
@require("admin")
def list_courses():
    return jsonify(db.query(
        """SELECT c.id, c.code, c.name, c.description, c.doctor_id, u.full_name AS doctor_name,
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
    return code, name, doctor_id, text(data, "description", 500, False)


@bp.post("/courses")
@require("admin")
def create_course():
    fields = _course_fields(body())
    try:
        row = db.one(
            "INSERT INTO courses (code, name, doctor_id, description) "
            "VALUES (%s, %s, %s, %s) RETURNING id", fields)
    except errors.UniqueViolation:
        raise ApiError("code_taken", 409)
    log("course_created", fields[0])
    return jsonify(row), 201


@bp.put("/courses/<int:course_id>")
@require("admin")
def update_course(course_id):
    fields = _course_fields(body())
    try:
        changed = db.execute(
            "UPDATE courses SET code = %s, name = %s, doctor_id = %s, description = %s "
            "WHERE id = %s", (*fields, course_id))
    except errors.UniqueViolation:
        raise ApiError("code_taken", 409)
    if not changed:
        raise ApiError("not_found", 404)
    log("course_updated", fields[0])
    return jsonify(ok=True)


@bp.delete("/courses/<int:course_id>")
@require("admin")
def delete_course(course_id):
    row = db.one("DELETE FROM courses WHERE id = %s RETURNING code", (course_id,))
    if not row:
        raise ApiError("not_found", 404)
    log("course_deleted", row["code"])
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
    log("enrollment_changed", f"course #{course_id}")
    return jsonify(ok=True)

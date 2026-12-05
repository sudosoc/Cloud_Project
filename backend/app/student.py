"""Student: see own quizzes, take them inside the time window and read results."""
from flask import Blueprint, g, jsonify

from . import db, grading
from .common import ApiError, body, iso, require

bp = Blueprint("student", __name__, url_prefix="/api/student")

# A student sees a quiz only if it is published and they are enrolled in its course.
_VISIBLE = """
    FROM quizzes z
    JOIN courses c ON c.id = z.course_id
    JOIN enrollments e ON e.course_id = c.id AND e.student_id = %(student)s
    LEFT JOIN attempts a ON a.quiz_id = z.id AND a.student_id = %(student)s
    WHERE z.published
"""

_COLUMNS = """
    SELECT z.id, z.title, z.description, z.starts_at, z.ends_at, z.duration_min,
           z.pass_percent, c.code AS course_code, c.name AS course_name,
           a.id AS attempt_id, a.score, a.max_score,
           (SELECT count(*) FROM questions q WHERE q.quiz_id = z.id) AS questions,
           CASE WHEN a.submitted_at IS NOT NULL THEN 'done'
                WHEN now() < z.starts_at THEN 'upcoming'
                WHEN a.id IS NOT NULL AND now() < a.deadline_at THEN 'in_progress'
                WHEN now() < z.ends_at AND a.id IS NULL THEN 'open'
                ELSE 'missed' END AS state
"""


@bp.get("/quizzes")
@require("student")
def quizzes():
    grading.finalize_expired()
    rows = db.query(_COLUMNS + _VISIBLE + " ORDER BY z.starts_at DESC",
                    {"student": g.user["id"]})
    return jsonify([iso(r, "starts_at", "ends_at") for r in rows])


@bp.post("/quizzes/<int:quiz_id>/start")
@require("student")
def start(quiz_id):
    row = db.one(_COLUMNS + _VISIBLE + " AND z.id = %(quiz)s",
                 {"student": g.user["id"], "quiz": quiz_id})
    if not row:
        raise ApiError("not_found", 404)
    if row["state"] == "in_progress":
        return jsonify(attempt_id=row["attempt_id"])
    if row["state"] != "open":
        raise ApiError("not_open", 409)
    # The deadline is the personal duration, cut off at the end of the quiz window.
    attempt = db.one(
        """INSERT INTO attempts (quiz_id, student_id, deadline_at)
           SELECT id, %s, LEAST(ends_at, now() + make_interval(mins => duration_min))
           FROM quizzes WHERE id = %s
           ON CONFLICT (quiz_id, student_id) DO UPDATE SET quiz_id = EXCLUDED.quiz_id
           RETURNING id AS attempt_id""",
        (g.user["id"], quiz_id),
    )
    return jsonify(attempt), 201


def _own_attempt(attempt_id, lock=False):
    row = db.one(
        """SELECT a.id, a.quiz_id, a.deadline_at, a.submitted_at, a.score, a.max_score,
                  z.title, z.pass_percent, z.ends_at, c.code AS course_code,
                  EXTRACT(EPOCH FROM (a.deadline_at - now()))::int AS seconds_left,
                  now() >= z.ends_at AS review_open
           FROM attempts a
           JOIN quizzes z ON z.id = a.quiz_id
           JOIN courses c ON c.id = z.course_id
           WHERE a.id = %s AND a.student_id = %s""" + (" FOR UPDATE OF a" if lock else ""),
        (attempt_id, g.user["id"]),
    )
    if not row:
        raise ApiError("not_found", 404)
    return row


@bp.get("/attempts/<int:attempt_id>")
@require("student")
def attempt(attempt_id):
    grading.finalize_expired()
    row = _own_attempt(attempt_id)
    done = row["submitted_at"] is not None
    # Correct answers are released only after the quiz closes for everyone.
    reveal = done and row["review_open"]
    questions = []
    if not done or reveal:
        questions = db.query(
            "SELECT id, kind, body, points, explanation FROM questions "
            "WHERE quiz_id = %s ORDER BY position", (row["quiz_id"],))
    chosen = {a["question_id"]: a["option_id"] for a in db.query(
        "SELECT question_id, option_id FROM answers WHERE attempt_id = %s", (attempt_id,))}
    for question in questions:
        options = db.query(
            "SELECT id, body, is_correct FROM options WHERE question_id = %s ORDER BY position",
            (question["id"],))
        if not reveal:
            del question["explanation"]
            for option in options:
                del option["is_correct"]
        question["options"] = options
        question["chosen"] = chosen.get(question["id"])
    row["questions"] = questions
    row["state"] = "done" if done else "in_progress"
    return jsonify(iso(row, "deadline_at", "submitted_at", "ends_at"))


def _check_writable(row):
    if row["submitted_at"] is not None:
        raise ApiError("already_submitted", 409)
    if row["seconds_left"] < -30:
        raise ApiError("time_over", 409)


@bp.put("/attempts/<int:attempt_id>/answers")
@require("student")
def save_answer(attempt_id):
    row = _own_attempt(attempt_id, lock=True)
    _check_writable(row)
    data = body()
    question_id, option_id = data.get("question_id"), data.get("option_id")
    if type(question_id) is not int or type(option_id) is not int:
        raise ApiError("invalid_answer")
    valid = db.one(
        "SELECT 1 FROM options o JOIN questions q ON q.id = o.question_id "
        "WHERE o.id = %s AND q.id = %s AND q.quiz_id = %s",
        (option_id, question_id, row["quiz_id"]),
    )
    if not valid:
        raise ApiError("invalid_answer")
    db.execute(
        "INSERT INTO answers (attempt_id, question_id, option_id) VALUES (%s, %s, %s) "
        "ON CONFLICT (attempt_id, question_id) DO UPDATE SET option_id = EXCLUDED.option_id",
        (attempt_id, question_id, option_id),
    )
    return jsonify(ok=True)


@bp.post("/attempts/<int:attempt_id>/submit")
@require("student")
def submit(attempt_id):
    row = _own_attempt(attempt_id, lock=True)
    if row["submitted_at"] is None:
        grading.finalize(attempt_id)
    return jsonify(ok=True)

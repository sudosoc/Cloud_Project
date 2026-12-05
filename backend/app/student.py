"""Student: own quizzes, taking them inside the time window, grades and review."""
import random

from flask import Blueprint, g, jsonify

from . import db, grading
from .common import ApiError, body, iso, log, require

bp = Blueprint("student", __name__, url_prefix="/api/student")

# A student sees a quiz only if it is published and they are enrolled in its course.
_VISIBLE = """
    FROM quizzes z
    JOIN courses c ON c.id = z.course_id
    JOIN enrollments e ON e.course_id = c.id AND e.student_id = %(student)s
    LEFT JOIN attempts a ON a.quiz_id = z.id AND a.student_id = %(student)s
    WHERE z.published
"""

# What the doctor allows the student to see.
_RESULT_VISIBLE = """(z.results_released OR z.result_mode = 'immediate'
    OR (z.result_mode = 'after_close' AND now() >= z.ends_at))"""
_REVIEW_VISIBLE = f"""({_RESULT_VISIBLE} AND (z.review_mode = 'immediate'
    OR (z.review_mode = 'after_close' AND now() >= z.ends_at)))"""

_COLUMNS = f"""
    SELECT z.id, z.title, z.description, z.starts_at, z.ends_at, z.duration_min,
           z.pass_percent, z.result_mode, z.review_mode,
           c.code AS course_code, c.name AS course_name,
           a.id AS attempt_id, a.submitted_at,
           CASE WHEN {_RESULT_VISIBLE} THEN a.score END AS score,
           CASE WHEN {_RESULT_VISIBLE} THEN a.max_score END AS max_score,
           {_RESULT_VISIBLE} AS result_visible,
           {_REVIEW_VISIBLE} AS review_visible,
           (SELECT count(*) FROM questions q WHERE q.quiz_id = z.id) AS questions,
           CASE WHEN a.submitted_at IS NOT NULL THEN 'done'
                WHEN now() < z.starts_at THEN 'upcoming'
                WHEN a.id IS NOT NULL AND now() < a.deadline_at THEN 'in_progress'
                WHEN now() < z.ends_at AND a.id IS NULL THEN 'open'
                ELSE 'missed' END AS state
"""


def _quizzes():
    rows = db.query(_COLUMNS + _VISIBLE + " ORDER BY z.starts_at DESC",
                    {"student": g.user["id"]})
    return [iso(r, "starts_at", "ends_at", "submitted_at") for r in rows]


@bp.get("/quizzes")
@require("student")
def quizzes():
    grading.finalize_expired()
    return jsonify(_quizzes())


@bp.get("/summary")
@require("student")
def summary():
    grading.finalize_expired()
    items = _quizzes()
    courses = db.query(
        """SELECT c.id, c.code, c.name, c.description, u.full_name AS doctor_name
           FROM enrollments e JOIN courses c ON c.id = e.course_id
           JOIN users u ON u.id = c.doctor_id
           WHERE e.student_id = %s ORDER BY c.code""", (g.user["id"],))
    announcements = db.query(
        """SELECT n.id, n.title, n.body, n.created_at, c.code AS course_code
           FROM announcements n JOIN courses c ON c.id = n.course_id
           JOIN enrollments e ON e.course_id = c.id AND e.student_id = %s
           ORDER BY n.id DESC LIMIT 10""", (g.user["id"],))
    graded = [q for q in items if q["state"] == "done" and q["max_score"]]
    percents = [100 * q["score"] / q["max_score"] for q in graded]
    totals = {
        "courses": len(courses),
        "available": sum(q["state"] in ("open", "in_progress") for q in items),
        "upcoming": sum(q["state"] == "upcoming" for q in items),
        "completed": sum(q["state"] == "done" for q in items),
        "passed": sum(p >= q["pass_percent"] for p, q in zip(percents, graded)),
        "average": round(sum(percents) / len(percents)) if percents else None,
    }
    return jsonify(totals=totals, courses=courses, quizzes=items,
                   announcements=[iso(a, "created_at") for a in announcements])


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
    log("quiz_started", row["title"])
    return jsonify(attempt), 201


def _own_attempt(attempt_id, lock=False):
    row = db.one(
        f"""SELECT a.id, a.quiz_id, a.started_at, a.deadline_at, a.submitted_at,
                   a.score, a.max_score, a.feedback,
                   z.title, z.pass_percent, z.ends_at, z.shuffle, z.result_mode, z.review_mode,
                   c.code AS course_code,
                   EXTRACT(EPOCH FROM (a.deadline_at - now()))::int AS seconds_left,
                   EXTRACT(EPOCH FROM (a.submitted_at - a.started_at))::int AS seconds_taken,
                   {_RESULT_VISIBLE} AS result_visible,
                   {_REVIEW_VISIBLE} AS review_visible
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
    questions = []
    if not done:
        questions = grading.questions_of(attempt_id, row["quiz_id"])
        for question in questions:
            for key in ("explanation", "manual_points", "awarded"):
                del question[key]
            for option in question["options"]:
                del option["is_correct"]
        if row["shuffle"]:
            # Seeded by the attempt, so the order stays the same after a reload.
            order = random.Random(attempt_id)
            order.shuffle(questions)
            for question in questions:
                if question["kind"] == "mcq":
                    order.shuffle(question["options"])
    elif row["review_visible"]:
        questions = grading.questions_of(attempt_id, row["quiz_id"])
    if done and not row["result_visible"]:
        row["score"] = row["max_score"] = None
        row["feedback"] = ""
    row["questions"] = questions
    row["state"] = "done" if done else "in_progress"
    return jsonify(iso(row, "started_at", "deadline_at", "submitted_at", "ends_at"))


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


@bp.post("/attempts/<int:attempt_id>/focus")
@require("student")
def focus_lost(attempt_id):
    """The student left the quiz page. Shown to the doctor as a hint, not as proof."""
    row = _own_attempt(attempt_id, lock=True)
    if row["submitted_at"] is None:
        db.execute("UPDATE attempts SET focus_lost = focus_lost + 1 WHERE id = %s", (attempt_id,))
    return jsonify(ok=True)


@bp.post("/attempts/<int:attempt_id>/submit")
@require("student")
def submit(attempt_id):
    row = _own_attempt(attempt_id, lock=True)
    if row["submitted_at"] is None:
        grading.finalize(attempt_id)
        log("quiz_submitted", row["title"])
    return jsonify(ok=True)

"""Doctor: build quizzes, schedule them and read the results."""
from datetime import datetime

from flask import Blueprint, g, jsonify

from . import db, grading
from .common import ApiError, body, integer, iso, require, text

bp = Blueprint("doctor", __name__, url_prefix="/api/doctor")


def _own_course(course_id):
    row = db.one("SELECT id FROM courses WHERE id = %s AND doctor_id = %s",
                 (course_id, g.user["id"]))
    if not row:
        raise ApiError("not_found", 404)


def _own_quiz(quiz_id):
    row = db.one(
        """SELECT z.*, c.code AS course_code, c.name AS course_name,
                  (SELECT count(*) FROM attempts a WHERE a.quiz_id = z.id) AS attempts
           FROM quizzes z JOIN courses c ON c.id = z.course_id
           WHERE z.id = %s AND c.doctor_id = %s""",
        (quiz_id, g.user["id"]),
    )
    if not row:
        raise ApiError("not_found", 404)
    return row


def _time(data, key):
    try:
        value = datetime.fromisoformat(data[key].replace("Z", "+00:00"))
    except (KeyError, ValueError, AttributeError):
        raise ApiError(f"invalid_{key}")
    if value.tzinfo is None:
        raise ApiError(f"invalid_{key}")
    return value


def _quiz_fields(data):
    course_id = integer(data, "course_id", 1, 2**31 - 1)
    _own_course(course_id)
    starts, ends = _time(data, "starts_at"), _time(data, "ends_at")
    if ends <= starts:
        raise ApiError("end_before_start")
    return (course_id, text(data, "title", 150), text(data, "description", 1000, False),
            starts, ends, integer(data, "duration_min", 1, 300),
            integer(data, "pass_percent", 0, 100))


def _questions(data):
    items = data.get("questions")
    if not isinstance(items, list) or len(items) > 100:
        raise ApiError("invalid_questions")
    result = []
    for item in items:
        if not isinstance(item, dict) or item.get("kind") not in ("mcq", "tf"):
            raise ApiError("invalid_questions")
        options = item.get("options")
        low, high = (2, 2) if item["kind"] == "tf" else (2, 6)
        if not isinstance(options, list) or not low <= len(options) <= high:
            raise ApiError("invalid_options")
        if not all(isinstance(o, dict) for o in options):
            raise ApiError("invalid_options")
        if sum(o.get("is_correct") is True for o in options) != 1:
            raise ApiError("one_correct_option")
        result.append((
            item["kind"], text(item, "body", 1000), text(item, "explanation", 1000, False),
            integer(item, "points", 1, 100),
            [(text(o, "body", 300), o.get("is_correct") is True) for o in options],
        ))
    return result


def _save_questions(quiz_id, questions):
    db.execute("DELETE FROM questions WHERE quiz_id = %s", (quiz_id,))
    for position, (kind, question, explanation, points, options) in enumerate(questions):
        row = db.one(
            "INSERT INTO questions (quiz_id, position, kind, body, explanation, points) "
            "VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
            (quiz_id, position, kind, question, explanation, points),
        )
        for index, (option, correct) in enumerate(options):
            db.execute(
                "INSERT INTO options (question_id, position, body, is_correct) "
                "VALUES (%s, %s, %s, %s)",
                (row["id"], index, option, correct),
            )


@bp.get("/courses")
@require("doctor")
def courses():
    return jsonify(db.query(
        """SELECT c.id, c.code, c.name,
                  (SELECT count(*) FROM enrollments e WHERE e.course_id = c.id) AS students,
                  (SELECT count(*) FROM quizzes z WHERE z.course_id = c.id)     AS quizzes
           FROM courses c WHERE c.doctor_id = %s ORDER BY c.code""",
        (g.user["id"],),
    ))


@bp.get("/quizzes")
@require("doctor")
def quizzes():
    grading.finalize_expired()
    rows = db.query(
        """SELECT z.id, z.title, z.starts_at, z.ends_at, z.duration_min, z.published,
                  c.code AS course_code, c.name AS course_name,
                  (SELECT count(*) FROM questions q WHERE q.quiz_id = z.id) AS questions,
                  (SELECT count(*) FROM attempts a WHERE a.quiz_id = z.id)  AS attempts,
                  CASE WHEN NOT z.published THEN 'draft'
                       WHEN now() < z.starts_at THEN 'upcoming'
                       WHEN now() < z.ends_at THEN 'open'
                       ELSE 'closed' END AS state
           FROM quizzes z JOIN courses c ON c.id = z.course_id
           WHERE c.doctor_id = %s ORDER BY z.starts_at DESC""",
        (g.user["id"],),
    )
    return jsonify([iso(r, "starts_at", "ends_at") for r in rows])


@bp.get("/quizzes/<int:quiz_id>")
@require("doctor")
def quiz(quiz_id):
    row = _own_quiz(quiz_id)
    questions = db.query(
        "SELECT id, kind, body, explanation, points FROM questions "
        "WHERE quiz_id = %s ORDER BY position", (quiz_id,))
    for question in questions:
        question["options"] = db.query(
            "SELECT body, is_correct FROM options WHERE question_id = %s ORDER BY position",
            (question["id"],))
    row["questions"] = questions
    return jsonify(iso(row, "starts_at", "ends_at", "created_at"))


@bp.post("/quizzes")
@require("doctor")
def create_quiz():
    data = body()
    fields, questions = _quiz_fields(data), _questions(data)
    row = db.one(
        "INSERT INTO quizzes (course_id, title, description, starts_at, ends_at, "
        "duration_min, pass_percent) VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id",
        fields,
    )
    _save_questions(row["id"], questions)
    return jsonify(row), 201


@bp.put("/quizzes/<int:quiz_id>")
@require("doctor")
def update_quiz(quiz_id):
    current = _own_quiz(quiz_id)
    data = body()
    fields = _quiz_fields(data)
    db.execute(
        "UPDATE quizzes SET course_id = %s, title = %s, description = %s, starts_at = %s, "
        "ends_at = %s, duration_min = %s, pass_percent = %s WHERE id = %s",
        (*fields, quiz_id),
    )
    # Questions are locked once a student has started, so marks stay fair.
    if not current["attempts"]:
        questions = _questions(data)
        if current["published"] and not questions:
            raise ApiError("no_questions")
        _save_questions(quiz_id, questions)
    return jsonify(ok=True, questions_locked=bool(current["attempts"]))


@bp.post("/quizzes/<int:quiz_id>/publish")
@require("doctor")
def publish(quiz_id):
    current = _own_quiz(quiz_id)
    published = body().get("published")
    if not isinstance(published, bool):
        raise ApiError("invalid_published")
    if published and not db.one("SELECT 1 FROM questions WHERE quiz_id = %s", (quiz_id,)):
        raise ApiError("no_questions")
    if not published and current["attempts"]:
        raise ApiError("has_attempts", 409)
    db.execute("UPDATE quizzes SET published = %s WHERE id = %s", (published, quiz_id))
    return jsonify(ok=True)


@bp.delete("/quizzes/<int:quiz_id>")
@require("doctor")
def delete_quiz(quiz_id):
    if _own_quiz(quiz_id)["attempts"]:
        raise ApiError("has_attempts", 409)
    db.execute("DELETE FROM quizzes WHERE id = %s", (quiz_id,))
    return jsonify(ok=True)


@bp.get("/quizzes/<int:quiz_id>/results")
@require("doctor")
def results(quiz_id):
    grading.finalize_expired()
    row = _own_quiz(quiz_id)
    students = db.query(
        """SELECT u.full_name, u.username, a.score, a.max_score, a.started_at, a.submitted_at
           FROM enrollments e
           JOIN users u ON u.id = e.student_id
           LEFT JOIN attempts a ON a.student_id = u.id AND a.quiz_id = %s
           WHERE e.course_id = %s
           ORDER BY a.score DESC NULLS LAST, u.full_name""",
        (quiz_id, row["course_id"]),
    )
    questions = db.query(
        """SELECT q.body,
                  count(a.id) AS answered,
                  count(a.id) FILTER (WHERE o.is_correct IS NOT TRUE) AS missed
           FROM questions q
           LEFT JOIN attempts a ON a.quiz_id = q.quiz_id AND a.submitted_at IS NOT NULL
           LEFT JOIN answers an ON an.attempt_id = a.id AND an.question_id = q.id
           LEFT JOIN options o ON o.id = an.option_id
           WHERE q.quiz_id = %s
           GROUP BY q.id ORDER BY q.position""",
        (quiz_id,),
    )
    return jsonify(
        title=row["title"], course_code=row["course_code"],
        pass_percent=row["pass_percent"],
        students=[iso(s, "started_at", "submitted_at") for s in students],
        questions=questions,
    )

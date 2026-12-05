"""Teaching: quizzes, scheduling, results, grading and announcements.

A doctor reaches only their own courses. The administrator reaches all of them.
"""
from datetime import datetime

from flask import Blueprint, g, jsonify

from . import db, grading
from .common import ApiError, body, integer, iso, log, require, text

bp = Blueprint("doctor", __name__, url_prefix="/api/doctor")

STAFF = ("doctor", "admin")
# Used in every query that must stay inside the signed-in person's courses.
_MINE = "(%(admin)s OR c.doctor_id = %(user)s)"


def _scope(**extra):
    return {"admin": g.user["role"] == "admin", "user": g.user["id"], **extra}


def _own_course(course_id):
    row = db.one(f"SELECT c.* FROM courses c WHERE c.id = %(id)s AND {_MINE}",
                 _scope(id=course_id))
    if not row:
        raise ApiError("not_found", 404)
    return row


def _own_quiz(quiz_id):
    row = db.one(
        f"""SELECT z.*, c.code AS course_code, c.name AS course_name,
                   (SELECT count(*) FROM attempts a WHERE a.quiz_id = z.id) AS attempts
            FROM quizzes z JOIN courses c ON c.id = z.course_id
            WHERE z.id = %(id)s AND {_MINE}""",
        _scope(id=quiz_id))
    if not row:
        raise ApiError("not_found", 404)
    return row


def _own_attempt(attempt_id):
    row = db.one(
        f"""SELECT a.*, z.title, z.pass_percent, c.code AS course_code,
                   u.full_name, u.username,
                   EXTRACT(EPOCH FROM (a.submitted_at - a.started_at))::int AS seconds_taken
            FROM attempts a
            JOIN quizzes z ON z.id = a.quiz_id
            JOIN courses c ON c.id = z.course_id
            JOIN users u ON u.id = a.student_id
            WHERE a.id = %(id)s AND {_MINE}""",
        _scope(id=attempt_id))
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


def _choice(data, key, allowed):
    value = data.get(key, allowed[0])
    if value not in allowed:
        raise ApiError(f"invalid_{key}")
    return value


def _quiz_fields(data):
    course_id = integer(data, "course_id", 1, 2**31 - 1)
    _own_course(course_id)
    starts, ends = _time(data, "starts_at"), _time(data, "ends_at")
    if ends <= starts:
        raise ApiError("end_before_start")
    return {
        "course_id": course_id,
        "title": text(data, "title", 150),
        "description": text(data, "description", 1000, False),
        "starts_at": starts,
        "ends_at": ends,
        "duration_min": integer(data, "duration_min", 1, 300),
        "pass_percent": integer(data, "pass_percent", 0, 100),
        "result_mode": _choice(data, "result_mode", ("immediate", "after_close", "manual")),
        "review_mode": _choice(data, "review_mode", ("after_close", "immediate", "never")),
        "shuffle": data.get("shuffle") is True,
    }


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


def _insert_quiz(fields):
    names = ", ".join(fields)
    values = ", ".join(f"%({name})s" for name in fields)
    return db.one(f"INSERT INTO quizzes ({names}) VALUES ({values}) RETURNING id", fields)


_QUIZ_LIST = f"""
    SELECT z.id, z.course_id, z.title, z.starts_at, z.ends_at, z.duration_min, z.published,
           z.result_mode, z.results_released, c.code AS course_code, c.name AS course_name,
           u.full_name AS doctor_name,
           (SELECT count(*) FROM questions q WHERE q.quiz_id = z.id) AS questions,
           (SELECT count(*) FROM attempts a WHERE a.quiz_id = z.id)  AS attempts,
           (SELECT count(*) FROM enrollments e WHERE e.course_id = c.id) AS students,
           CASE WHEN NOT z.published THEN 'draft'
                WHEN now() < z.starts_at THEN 'upcoming'
                WHEN now() < z.ends_at THEN 'open'
                ELSE 'closed' END AS state
    FROM quizzes z JOIN courses c ON c.id = z.course_id
    JOIN users u ON u.id = c.doctor_id
    WHERE {_MINE}
"""


def _quiz_list(extra="", **params):
    rows = db.query(_QUIZ_LIST + extra + " ORDER BY z.starts_at DESC", _scope(**params))
    return [iso(r, "starts_at", "ends_at") for r in rows]


_COURSE_LIST = f"""
    SELECT c.id, c.code, c.name, c.description,
           (SELECT count(*) FROM enrollments e WHERE e.course_id = c.id) AS students,
           (SELECT count(*) FROM quizzes z WHERE z.course_id = c.id)     AS quizzes,
           (SELECT round(avg(100.0 * a.score / NULLIF(a.max_score, 0)))::int
              FROM attempts a JOIN quizzes z ON z.id = a.quiz_id
              WHERE z.course_id = c.id AND a.submitted_at IS NOT NULL)   AS average
    FROM courses c WHERE {_MINE} ORDER BY c.code
"""


@bp.get("/summary")
@require(*STAFF)
def summary():
    grading.finalize_expired()
    totals = db.one(
        f"""SELECT count(DISTINCT c.id) AS courses,
                   (SELECT count(DISTINCT e.student_id) FROM enrollments e
                      JOIN courses c ON c.id = e.course_id WHERE {_MINE}) AS students,
                   count(DISTINCT z.id) AS quizzes,
                   count(a.id) FILTER (WHERE a.submitted_at IS NOT NULL) AS attempts,
                   round(avg(100.0 * a.score / NULLIF(a.max_score, 0))
                         FILTER (WHERE a.submitted_at IS NOT NULL))::int AS average
            FROM courses c
            LEFT JOIN quizzes z ON z.course_id = c.id
            LEFT JOIN attempts a ON a.quiz_id = z.id
            WHERE {_MINE}""",
        _scope())
    recent = db.query(
        f"""SELECT a.id, u.full_name, z.title, a.score, a.max_score, a.submitted_at
            FROM attempts a JOIN users u ON u.id = a.student_id
            JOIN quizzes z ON z.id = a.quiz_id JOIN courses c ON c.id = z.course_id
            WHERE a.submitted_at IS NOT NULL AND {_MINE}
            ORDER BY a.submitted_at DESC LIMIT 8""",
        _scope())
    return jsonify(totals=totals,
                   courses=db.query(_COURSE_LIST, _scope()),
                   active=_quiz_list(" AND z.published AND now() < z.ends_at"),
                   recent=[iso(r, "submitted_at") for r in recent])


@bp.get("/courses")
@require(*STAFF)
def courses():
    return jsonify(db.query(_COURSE_LIST, _scope()))


@bp.get("/courses/<int:course_id>")
@require(*STAFF)
def course(course_id):
    grading.finalize_expired()
    row = _own_course(course_id)
    students = db.query(
        """SELECT u.id, u.full_name, u.username, u.email, u.department,
                  count(a.id) AS attempts,
                  round(avg(100.0 * a.score / NULLIF(a.max_score, 0)))::int AS average
           FROM enrollments e JOIN users u ON u.id = e.student_id
           LEFT JOIN attempts a ON a.student_id = u.id AND a.submitted_at IS NOT NULL
                AND a.quiz_id IN (SELECT id FROM quizzes WHERE course_id = e.course_id)
           WHERE e.course_id = %s GROUP BY u.id ORDER BY u.full_name""",
        (course_id,))
    announcements = db.query(
        "SELECT id, title, body, created_at FROM announcements WHERE course_id = %s "
        "ORDER BY id DESC", (course_id,))
    return jsonify(course=row, students=students,
                   quizzes=_quiz_list(" AND c.id = %(course)s", course=course_id),
                   announcements=[iso(a, "created_at") for a in announcements])


@bp.post("/courses/<int:course_id>/announcements")
@require(*STAFF)
def announce(course_id):
    row = _own_course(course_id)
    data = body()
    db.execute(
        "INSERT INTO announcements (course_id, author_id, title, body) VALUES (%s, %s, %s, %s)",
        (course_id, g.user["id"], text(data, "title", 150), text(data, "body", 2000)))
    log("announcement", row["code"])
    return jsonify(ok=True), 201


@bp.delete("/announcements/<int:announcement_id>")
@require(*STAFF)
def delete_announcement(announcement_id):
    row = db.one("SELECT course_id FROM announcements WHERE id = %s", (announcement_id,))
    if not row:
        raise ApiError("not_found", 404)
    _own_course(row["course_id"])
    db.execute("DELETE FROM announcements WHERE id = %s", (announcement_id,))
    return jsonify(ok=True)


@bp.get("/quizzes")
@require(*STAFF)
def quizzes():
    grading.finalize_expired()
    return jsonify(_quiz_list())


@bp.get("/quizzes/<int:quiz_id>")
@require(*STAFF)
def quiz(quiz_id):
    row = _own_quiz(quiz_id)
    questions = db.query(
        "SELECT id, kind, body, explanation, points FROM questions "
        "WHERE quiz_id = %s ORDER BY position", (quiz_id,))
    for question in questions:
        question["options"] = db.query(
            "SELECT id, body, is_correct FROM options WHERE question_id = %s ORDER BY position",
            (question["id"],))
    row["questions"] = questions
    return jsonify(iso(row, "starts_at", "ends_at", "created_at"))


@bp.post("/quizzes")
@require(*STAFF)
def create_quiz():
    data = body()
    fields, questions = _quiz_fields(data), _questions(data)
    row = _insert_quiz(fields)
    _save_questions(row["id"], questions)
    log("quiz_created", fields["title"])
    return jsonify(row), 201


@bp.put("/quizzes/<int:quiz_id>")
@require(*STAFF)
def update_quiz(quiz_id):
    current = _own_quiz(quiz_id)
    data = body()
    fields = _quiz_fields(data)
    assignments = ", ".join(f"{name} = %({name})s" for name in fields)
    db.execute(f"UPDATE quizzes SET {assignments} WHERE id = %(id)s", {**fields, "id": quiz_id})
    # Questions are locked once a student has started, so marks stay fair.
    if not current["attempts"]:
        questions = _questions(data)
        if current["published"] and not questions:
            raise ApiError("no_questions")
        _save_questions(quiz_id, questions)
    log("quiz_updated", fields["title"])
    return jsonify(ok=True, questions_locked=bool(current["attempts"]))


@bp.post("/quizzes/<int:quiz_id>/duplicate")
@require(*STAFF)
def duplicate(quiz_id):
    _own_quiz(quiz_id)
    row = db.one(
        """INSERT INTO quizzes (course_id, title, description, starts_at, ends_at, duration_min,
                                pass_percent, result_mode, review_mode, shuffle)
           SELECT course_id, left(title || ' (copy)', 150), description, starts_at, ends_at,
                  duration_min, pass_percent, result_mode, review_mode, shuffle
           FROM quizzes WHERE id = %s RETURNING id""", (quiz_id,))
    for question in db.query("SELECT id FROM questions WHERE quiz_id = %s ORDER BY position",
                             (quiz_id,)):
        copy = db.one(
            "INSERT INTO questions (quiz_id, position, kind, body, explanation, points) "
            "SELECT %s, position, kind, body, explanation, points FROM questions WHERE id = %s "
            "RETURNING id", (row["id"], question["id"]))
        db.execute(
            "INSERT INTO options (question_id, position, body, is_correct) "
            "SELECT %s, position, body, is_correct FROM options WHERE question_id = %s",
            (copy["id"], question["id"]))
    return jsonify(row), 201


@bp.post("/quizzes/<int:quiz_id>/publish")
@require(*STAFF)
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
    log("quiz_published" if published else "quiz_unpublished", current["title"])
    return jsonify(ok=True)


@bp.post("/quizzes/<int:quiz_id>/release")
@require(*STAFF)
def release(quiz_id):
    current = _own_quiz(quiz_id)
    released = body().get("released")
    if not isinstance(released, bool):
        raise ApiError("invalid_released")
    db.execute("UPDATE quizzes SET results_released = %s WHERE id = %s", (released, quiz_id))
    log("results_released" if released else "results_hidden", current["title"])
    return jsonify(ok=True)


@bp.delete("/quizzes/<int:quiz_id>")
@require(*STAFF)
def delete_quiz(quiz_id):
    current = _own_quiz(quiz_id)
    # Only the administrator may remove a quiz together with its submissions.
    if current["attempts"] and g.user["role"] != "admin":
        raise ApiError("has_attempts", 409)
    db.execute("DELETE FROM quizzes WHERE id = %s", (quiz_id,))
    log("quiz_deleted", current["title"])
    return jsonify(ok=True)


@bp.get("/quizzes/<int:quiz_id>/results")
@require(*STAFF)
def results(quiz_id):
    grading.finalize_expired()
    row = _own_quiz(quiz_id)
    students = db.query(
        """SELECT u.full_name, u.username, a.id AS attempt_id, a.score, a.max_score,
                  a.started_at, a.submitted_at, a.focus_lost,
                  EXTRACT(EPOCH FROM (a.submitted_at - a.started_at))::int AS seconds_taken,
                  (SELECT count(*) FROM answers an
                    WHERE an.attempt_id = a.id AND an.option_id IS NOT NULL) AS answered
           FROM users u
           LEFT JOIN attempts a ON a.student_id = u.id AND a.quiz_id = %(quiz)s
           WHERE a.id IS NOT NULL OR u.id IN
                 (SELECT student_id FROM enrollments WHERE course_id = %(course)s)
           ORDER BY a.score DESC NULLS LAST, u.full_name""",
        {"quiz": quiz_id, "course": row["course_id"]})
    questions = db.query(
        """SELECT q.id, q.body, q.points,
                  count(a.id) AS answered,
                  count(a.id) FILTER (WHERE COALESCE(an.manual_points,
                        CASE WHEN o.is_correct THEN q.points ELSE 0 END) < q.points) AS missed
           FROM questions q
           LEFT JOIN attempts a ON a.quiz_id = q.quiz_id AND a.submitted_at IS NOT NULL
           LEFT JOIN answers an ON an.attempt_id = a.id AND an.question_id = q.id
           LEFT JOIN options o ON o.id = an.option_id
           WHERE q.quiz_id = %s
           GROUP BY q.id ORDER BY q.position""",
        (quiz_id,))
    for question in questions:
        question["options"] = db.query(
            "SELECT id, body, is_correct FROM options WHERE question_id = %s ORDER BY position",
            (question["id"],))
    return jsonify(
        title=row["title"], course_code=row["course_code"], pass_percent=row["pass_percent"],
        result_mode=row["result_mode"], results_released=row["results_released"],
        questions_count=len(questions),
        students=[iso(s, "started_at", "submitted_at") for s in students],
        questions=questions)


@bp.get("/attempts/<int:attempt_id>")
@require(*STAFF)
def attempt(attempt_id):
    grading.finalize_expired()
    row = _own_attempt(attempt_id)
    row["questions"] = grading.questions_of(attempt_id, row["quiz_id"])
    return jsonify(iso(row, "started_at", "deadline_at", "submitted_at"))


def _submitted(attempt_id):
    row = _own_attempt(attempt_id)
    if row["submitted_at"] is None:
        raise ApiError("not_submitted", 409)
    return row


@bp.put("/attempts/<int:attempt_id>/grade")
@require(*STAFF)
def grade(attempt_id):
    """Set the mark of one question by hand. points = null returns to automatic marking."""
    row = _submitted(attempt_id)
    data = body()
    question = db.one("SELECT id, points FROM questions WHERE id = %s AND quiz_id = %s",
                      (integer(data, "question_id", 1, 2**31 - 1), row["quiz_id"]))
    if not question:
        raise ApiError("not_found", 404)
    points = data.get("points")
    if points is not None:
        points = integer(data, "points", 0, question["points"])
    db.execute(
        "INSERT INTO answers (attempt_id, question_id, manual_points) VALUES (%s, %s, %s) "
        "ON CONFLICT (attempt_id, question_id) DO UPDATE SET manual_points = EXCLUDED.manual_points",
        (attempt_id, question["id"], points))
    grading.recalculate(attempt_id=attempt_id)
    log("grade_changed", f"{row['username']} / {row['title']}")
    return jsonify(ok=True)


@bp.put("/attempts/<int:attempt_id>/feedback")
@require(*STAFF)
def feedback(attempt_id):
    _submitted(attempt_id)
    db.execute("UPDATE attempts SET feedback = %s WHERE id = %s",
               (text(body(), "feedback", 1000, False), attempt_id))
    return jsonify(ok=True)


@bp.delete("/attempts/<int:attempt_id>")
@require(*STAFF)
def reset_attempt(attempt_id):
    """Remove an attempt so that the student can take the quiz again."""
    row = _own_attempt(attempt_id)
    db.execute("DELETE FROM attempts WHERE id = %s", (attempt_id,))
    log("attempt_reset", f"{row['username']} / {row['title']}")
    return jsonify(ok=True)


@bp.post("/questions/<int:question_id>/regrade")
@require(*STAFF)
def regrade(question_id):
    """Fix a wrong answer key, or give everyone the marks of a faulty question."""
    question = db.one("SELECT id, quiz_id, points FROM questions WHERE id = %s", (question_id,))
    if not question:
        raise ApiError("not_found", 404)
    current = _own_quiz(question["quiz_id"])
    data = body()
    if data.get("award_all") is True:
        db.execute(
            "INSERT INTO answers (attempt_id, question_id, manual_points) "
            "SELECT id, %s, %s FROM attempts WHERE quiz_id = %s AND submitted_at IS NOT NULL "
            "ON CONFLICT (attempt_id, question_id) DO UPDATE SET manual_points = EXCLUDED.manual_points",
            (question_id, question["points"], question["quiz_id"]))
    else:
        option_id = integer(data, "option_id", 1, 2**31 - 1)
        if not db.one("SELECT 1 FROM options WHERE id = %s AND question_id = %s",
                      (option_id, question_id)):
            raise ApiError("invalid_option_id")
        db.execute("UPDATE options SET is_correct = (id = %s) WHERE question_id = %s",
                   (option_id, question_id))
        db.execute("UPDATE answers SET manual_points = NULL WHERE question_id = %s", (question_id,))
    grading.recalculate(quiz_id=question["quiz_id"])
    log("question_regraded", current["title"])
    return jsonify(ok=True)

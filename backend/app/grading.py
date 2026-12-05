"""Marking attempts. A doctor's manual mark always wins over the automatic one."""
from . import db

_SCORE = """
    (SELECT COALESCE(sum(COALESCE(an.manual_points,
                                  CASE WHEN o.is_correct THEN q.points ELSE 0 END)), 0)
     FROM questions q
     LEFT JOIN answers an ON an.question_id = q.id AND an.attempt_id = a.id
     LEFT JOIN options o ON o.id = an.option_id
     WHERE q.quiz_id = a.quiz_id)
"""
_MAX = "(SELECT COALESCE(sum(points), 0) FROM questions WHERE quiz_id = a.quiz_id)"


def finalize(attempt_id):
    """Mark an attempt from its saved answers and close it. Safe to call twice."""
    db.execute(
        f"UPDATE attempts a SET submitted_at = LEAST(now(), a.deadline_at), "
        f"score = {_SCORE}, max_score = {_MAX} "
        f"WHERE a.id = %s AND a.submitted_at IS NULL",
        (attempt_id,),
    )


def recalculate(attempt_id=None, quiz_id=None):
    """Recompute marks of submitted attempts after a grading change."""
    column, value = ("a.id", attempt_id) if attempt_id else ("a.quiz_id", quiz_id)
    db.execute(
        f"UPDATE attempts a SET score = {_SCORE}, max_score = {_MAX} "
        f"WHERE {column} = %s AND a.submitted_at IS NOT NULL",
        (value,),
    )


def finalize_expired():
    """Close attempts whose time ran out while the student was away."""
    rows = db.query(
        "SELECT id FROM attempts WHERE submitted_at IS NULL "
        "AND deadline_at < now() - interval '30 seconds' FOR UPDATE SKIP LOCKED"
    )
    for row in rows:
        finalize(row["id"])


def questions_of(attempt_id, quiz_id):
    """Every question of an attempt with its options, the choice made and the mark given."""
    questions = db.query(
        """SELECT q.id, q.kind, q.body, q.points, q.explanation,
                  an.option_id AS chosen, an.manual_points,
                  COALESCE(an.manual_points,
                           CASE WHEN o.is_correct THEN q.points ELSE 0 END) AS awarded
           FROM questions q
           LEFT JOIN answers an ON an.question_id = q.id AND an.attempt_id = %s
           LEFT JOIN options o ON o.id = an.option_id
           WHERE q.quiz_id = %s ORDER BY q.position""",
        (attempt_id, quiz_id),
    )
    options = db.query(
        "SELECT o.id, o.question_id, o.body, o.is_correct FROM options o "
        "JOIN questions q ON q.id = o.question_id WHERE q.quiz_id = %s ORDER BY o.position",
        (quiz_id,),
    )
    for question in questions:
        question["options"] = [o for o in options if o["question_id"] == question["id"]]
    return questions

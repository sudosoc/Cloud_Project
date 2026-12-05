"""Marking an attempt."""
from . import db


def finalize(attempt_id):
    """Mark an attempt from its saved answers and close it. Safe to call twice."""
    db.execute(
        """UPDATE attempts a SET
             submitted_at = LEAST(now(), a.deadline_at),
             score = (SELECT COALESCE(sum(q.points), 0)
                      FROM answers an
                      JOIN options o   ON o.id = an.option_id AND o.is_correct
                      JOIN questions q ON q.id = an.question_id
                      WHERE an.attempt_id = a.id),
             max_score = (SELECT COALESCE(sum(points), 0) FROM questions
                          WHERE quiz_id = a.quiz_id)
           WHERE a.id = %s AND a.submitted_at IS NULL""",
        (attempt_id,),
    )


def finalize_expired():
    """Close attempts whose time ran out while the student was away."""
    rows = db.query(
        "SELECT id FROM attempts WHERE submitted_at IS NULL "
        "AND deadline_at < now() - interval '30 seconds' FOR UPDATE SKIP LOCKED"
    )
    for row in rows:
        finalize(row["id"])

"""First-start data. Passwords come from the environment, never from the code.

ADMIN_PASSWORD creates the administrator. SEED_DEMO=true adds synthetic doctors,
students, courses and quizzes that all use DEMO_PASSWORD.
"""
import os
import time
from pathlib import Path

import psycopg
from werkzeug.security import generate_password_hash

from .db import connect

UPGRADE = Path(__file__).with_name("upgrade.sql")

QUESTIONS = [
    ("mcq", "Which sign most often points to a phishing email?",
     "Attackers create urgency so that you act before you check.",
     ["An urgent request to confirm your password", "A message from a classmate about a lecture",
      "A newsletter you subscribed to", "A calendar reminder you created"], 0),
    ("mcq", "What is the safest way to manage many passwords?",
     "A password manager creates and stores a different strong password for every site.",
     ["Use one strong password everywhere", "Use a password manager",
      "Write them in a shared document", "Add a number to the same word"], 1),
    ("tf", "Multi-factor authentication protects an account even if the password leaks.",
     "The attacker still needs the second factor.", ["True", "False"], 0),
    ("tf", "A padlock in the address bar proves that a website is honest.",
     "It only means the connection is encrypted.", ["True", "False"], 1),
    ("mcq", "You find a USB drive in the car park. What should you do?",
     "Unknown devices can carry malware.",
     ["Open it to find the owner", "Hand it to IT without plugging it in",
      "Format it and keep it", "Plug it into a lab computer"], 1),
]


def _user(cur, username, full_name, role, secret):
    cur.execute(
        "INSERT INTO users (username, full_name, role, password_hash) VALUES (%s, %s, %s, %s) "
        "ON CONFLICT (username) DO NOTHING",
        (username, full_name, role, generate_password_hash(secret)),
    )
    return cur.execute("SELECT id FROM users WHERE username = %s", (username,)).fetchone()["id"]


def _quiz(cur, course_id, title, start, end, minutes):
    if cur.execute("SELECT 1 FROM quizzes WHERE course_id = %s AND title = %s",
                   (course_id, title)).fetchone():
        return
    quiz_id = cur.execute(
        "INSERT INTO quizzes (course_id, title, description, starts_at, ends_at, duration_min, "
        "pass_percent, published) VALUES (%s, %s, %s, now() + %s::interval, "
        "now() + %s::interval, %s, 60, TRUE) RETURNING id",
        (course_id, title, "Synthetic demonstration quiz.", start, end, minutes),
    ).fetchone()["id"]
    for position, (kind, question, explanation, options, correct) in enumerate(QUESTIONS):
        question_id = cur.execute(
            "INSERT INTO questions (quiz_id, position, kind, body, explanation) "
            "VALUES (%s, %s, %s, %s, %s) RETURNING id",
            (quiz_id, position, kind, question, explanation),
        ).fetchone()["id"]
        for index, option in enumerate(options):
            cur.execute(
                "INSERT INTO options (question_id, position, body, is_correct) "
                "VALUES (%s, %s, %s, %s)",
                (question_id, index, option, index == correct),
            )


def _sample_attempts(cur, course_id, title):
    """Finished attempts with different marks, so the dashboards have something to show."""
    quiz_id = cur.execute("SELECT id FROM quizzes WHERE course_id = %s AND title = %s",
                          (course_id, title)).fetchone()["id"]
    students = cur.execute("SELECT student_id FROM enrollments WHERE course_id = %s "
                           "ORDER BY student_id", (course_id,)).fetchall()
    questions = cur.execute("SELECT id FROM questions WHERE quiz_id = %s ORDER BY position",
                            (quiz_id,)).fetchall()
    for number, student in enumerate(students):
        right = len(questions) - number % 4
        attempt_id = cur.execute(
            "INSERT INTO attempts (quiz_id, student_id, started_at, deadline_at, submitted_at, "
            "score, max_score) VALUES (%s, %s, now() - interval '60 hours', "
            "now() - interval '59 hours', now() - interval '60 hours' + make_interval(secs => %s), "
            "%s, %s) RETURNING id",
            (quiz_id, student["student_id"], 150 + 47 * number, right, len(questions))
        ).fetchone()["id"]
        for index, question in enumerate(questions):
            cur.execute(
                "INSERT INTO answers (attempt_id, question_id, option_id) "
                "SELECT %s, %s, id FROM options WHERE question_id = %s AND is_correct = %s "
                "ORDER BY position LIMIT 1",
                (attempt_id, question["id"], question["id"], index < right))


def seed(connection):
    cur = connection.cursor()
    if not cur.execute("SELECT 1 FROM users WHERE role = 'admin'").fetchone():
        _user(cur, "admin", "Portal Administrator", "admin", os.environ["ADMIN_PASSWORD"])
        print("Created the administrator account.")

    if os.environ.get("SEED_DEMO", "").lower() != "true":
        return
    if cur.execute("SELECT 1 FROM courses").fetchone():
        return
    secret = os.environ["DEMO_PASSWORD"]
    doctor1 = _user(cur, "dr.nour", "Dr. Nour (demo)", "doctor", secret)
    doctor2 = _user(cur, "dr.karim", "Dr. Karim (demo)", "doctor", secret)
    students = [_user(cur, f"student{i}", f"Test Student {i}", "student", secret)
                for i in range(1, 7)]
    courses = []
    for code, name, doctor in (("SEC101", "Security Awareness", doctor1),
                               ("NET201", "Network Safety", doctor2)):
        courses.append(cur.execute(
            "INSERT INTO courses (code, name, doctor_id) VALUES (%s, %s, %s) RETURNING id",
            (code, name, doctor)).fetchone()["id"])
    for index, student in enumerate(students):
        for course in (courses if index < 2 else [courses[index % 2]]):
            cur.execute("INSERT INTO enrollments VALUES (%s, %s)", (course, student))
    _quiz(cur, courses[0], "Phishing and Passwords", "-1 hour", "7 days", 15)
    _quiz(cur, courses[0], "Midterm Awareness Check", "3 days", "4 days", 20)
    _quiz(cur, courses[1], "Safe Browsing Basics", "-1 hour", "7 days", 10)
    _quiz(cur, courses[0], "Week 1 Warm-up", "-3 days", "-2 days", 10)
    _sample_attempts(cur, courses[0], "Week 1 Warm-up")
    cur.execute(
        "INSERT INTO announcements (course_id, author_id, title, body) VALUES (%s, %s, %s, %s)",
        (courses[0], doctor1, "Welcome", "Synthetic announcement: read the lecture notes before the quiz."))
    print("Added synthetic demonstration data.")


def main():
    for attempt in range(30):
        try:
            with connect() as connection:
                # Copies starting together take turns.
                connection.execute("SELECT pg_advisory_xact_lock(322)")
                connection.execute(UPGRADE.read_text(encoding="utf-8"))
                seed(connection)
            return
        except psycopg.OperationalError:
            print("Waiting for the database...")
            time.sleep(2)
    raise SystemExit("The database did not become ready.")


if __name__ == "__main__":
    main()

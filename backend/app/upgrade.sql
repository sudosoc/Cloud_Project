-- Applied at every backend start. Each statement is safe to repeat, so existing data is kept.

ALTER TABLE users ADD COLUMN IF NOT EXISTS email         TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone         TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS department    TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio           TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

ALTER TABLE courses ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';

ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS result_mode TEXT NOT NULL DEFAULT 'immediate'
    CHECK (result_mode IN ('immediate', 'after_close', 'manual'));
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS review_mode TEXT NOT NULL DEFAULT 'after_close'
    CHECK (review_mode IN ('immediate', 'after_close', 'never'));
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS results_released BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS shuffle BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE attempts ADD COLUMN IF NOT EXISTS feedback   TEXT NOT NULL DEFAULT '';
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS focus_lost INTEGER NOT NULL DEFAULT 0;

-- A doctor may grade a question the student left empty.
ALTER TABLE answers ALTER COLUMN option_id DROP NOT NULL;
ALTER TABLE answers ADD COLUMN IF NOT EXISTS manual_points INTEGER;

CREATE TABLE IF NOT EXISTS activity (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action     TEXT NOT NULL,
    detail     TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS announcements (
    id         SERIAL PRIMARY KEY,
    course_id  INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

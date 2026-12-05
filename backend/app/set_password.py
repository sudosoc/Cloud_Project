"""Set one password on the built-in accounts. Run by scripts/set_password.sh."""
import os

from werkzeug.security import generate_password_hash

from .db import connect

ACCOUNTS = ["admin", "dr.nour", "dr.karim"] + [f"student{i}" for i in range(1, 7)]


def main():
    password = os.environ["NEW_PASSWORD"]
    with connect() as connection:
        for username in ACCOUNTS:
            changed = connection.execute(
                "UPDATE users SET password_hash = %s, active = TRUE WHERE username = %s",
                (generate_password_hash(password), username),
            ).rowcount
            print(f"{username}: {'updated' if changed else 'not found'}")


if __name__ == "__main__":
    main()

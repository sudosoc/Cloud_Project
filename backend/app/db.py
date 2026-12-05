"""Database access: one connection per request, committed only if the request succeeds."""
import os

import psycopg
from flask import g
from psycopg.rows import dict_row


def connect():
    return psycopg.connect(
        host=os.environ.get("DB_HOST", "db"),
        port=os.environ.get("DB_PORT", "5432"),
        dbname=os.environ.get("DB_NAME", "quiz"),
        user=os.environ.get("DB_USER", "quiz"),
        password=os.environ["DB_PASSWORD"],
        connect_timeout=5,
        row_factory=dict_row,
    )


def conn():
    if "conn" not in g:
        g.conn = connect()
    return g.conn


def query(sql, params=()):
    return conn().execute(sql, params).fetchall()


def one(sql, params=()):
    return conn().execute(sql, params).fetchone()


def execute(sql, params=()):
    return conn().execute(sql, params).rowcount


def close(error=None):
    connection = g.pop("conn", None)
    if connection is None:
        return
    try:
        if error is None:
            connection.commit()
        else:
            connection.rollback()
    finally:
        connection.close()

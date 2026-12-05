"""Exam Portal Docker Manager: a small web interface over the Docker command line.

Access to the Docker socket is equal to root on the machine, therefore:
every request needs a sign-in, commands are built from fixed lists (never a shell),
and actions are limited to the containers of the exam portal.
"""
import hmac
import json
import os
import subprocess
import time
from datetime import timedelta

from flask import Flask, jsonify, request, send_from_directory, session

PROJECT = os.environ.get("PROJECT", "exam-portal")
PROJECT_DIR = os.environ.get("PROJECT_DIR", "/project")
PASSWORD = os.environ["MANAGER_PASSWORD"]
LABEL = "com.docker.compose.project"
SERVICE = "com.docker.compose.service"
SECRET_WORDS = ("PASSWORD", "SECRET", "TOKEN", "KEY")

app = Flask(__name__, static_folder=None)
app.config.update(
    SECRET_KEY=os.environ["SECRET_KEY"] + "-manager",
    SESSION_COOKIE_NAME="manager_session",
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Strict",
    PERMANENT_SESSION_LIFETIME=timedelta(hours=4),
    MAX_CONTENT_LENGTH=16 * 1024,
)

failures = {}  # address -> times of recent wrong passwords (one worker process)


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def docker(*args, timeout=30):
    try:
        done = subprocess.run(["docker", *args], capture_output=True, text=True,
                              errors="replace", timeout=timeout)
    except subprocess.TimeoutExpired:
        raise Problem("Docker did not answer in time.", 504)
    if done.returncode != 0:
        raise Problem((done.stderr or "Docker command failed.").strip()[-600:], 502)
    return done.stdout


def rows(*args, **kwargs):
    """Run a command that prints one JSON object per line."""
    out = docker(*args, "--format", "{{json .}}", **kwargs)
    return [json.loads(line) for line in out.splitlines() if line.strip()]


def containers():
    ids = docker("ps", "-aq").split()
    if not ids:
        return []
    result = []
    for item in json.loads(docker("inspect", *ids)):
        labels = item["Config"].get("Labels") or {}
        state = item["State"]
        ports = sorted({f'{b["HostPort"]}→{inner}'
                        for inner, binds in (item["NetworkSettings"].get("Ports") or {}).items()
                        for b in (binds or [])})
        result.append({
            "id": item["Id"][:12],
            "name": item["Name"].lstrip("/"),
            "image": item["Config"]["Image"],
            "project": labels.get(LABEL, ""),
            "service": labels.get(SERVICE, ""),
            "managed": labels.get(LABEL) == PROJECT,
            "state": state["Status"],
            "health": (state.get("Health") or {}).get("Status", ""),
            "started": state.get("StartedAt", ""),
            "restarts": item.get("RestartCount", 0),
            "ports": ports,
            "networks": sorted(item["NetworkSettings"].get("Networks") or {}),
        })
    return sorted(result, key=lambda c: (not c["managed"], c["name"]))


def find(container_id, managed=False):
    for item in containers():
        if item["id"] == container_id:
            if managed and not item["managed"]:
                raise Problem("Only exam portal containers can be controlled here.", 403)
            return item
    raise Problem("Container not found.", 404)


@app.before_request
def guard():
    if not request.path.startswith("/api/"):
        return None
    if request.method == "POST" and not request.is_json:
        raise Problem("JSON required.", 415)
    if request.path not in ("/api/login", "/api/health") and not session.get("ok"):
        raise Problem("Sign in first.", 401)
    return None


@app.after_request
def headers(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
    return response


@app.errorhandler(Problem)
def problem(error):
    return jsonify(error=str(error)), error.status


@app.get("/")
def index():
    return send_from_directory("static", "index.html")


@app.get("/static/<path:name>")
def static_files(name):
    return send_from_directory("static", name)


@app.get("/api/health")
def health():
    return jsonify(status="ok")


@app.post("/api/login")
def login():
    address, now = request.remote_addr, time.time()
    recent = [t for t in failures.get(address, []) if now - t < 60]
    if len(recent) >= 8:
        raise Problem("Too many attempts. Wait a minute.", 429)
    given = (request.get_json(silent=True) or {}).get("password")
    if not isinstance(given, str) or not hmac.compare_digest(given.encode(), PASSWORD.encode()):
        failures[address] = recent + [now]
        raise Problem("Wrong password.", 401)
    session.clear()
    session.permanent = True
    session["ok"] = True
    return jsonify(ok=True)


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/overview")
def overview():
    info = json.loads(docker("info", "--format", "{{json .}}"))
    return jsonify(
        project=PROJECT,
        host={"name": info.get("Name"), "os": info.get("OperatingSystem"),
              "docker": info.get("ServerVersion"), "cpus": info.get("NCPU"),
              "memory": info.get("MemTotal"), "images": info.get("Images")},
        containers=containers(),
        disk=rows("system", "df"),
    )


@app.get("/api/stats")
def stats():
    return jsonify(rows("stats", "--no-stream"))


@app.get("/api/resources")
def resources():
    names = [n["Name"] for n in rows("network", "ls")]
    networks = []
    if names:
        for net in json.loads(docker("network", "inspect", *names)):
            networks.append({
                "name": net["Name"], "driver": net["Driver"],
                "subnet": ", ".join(c.get("Subnet", "") for c in (net["IPAM"].get("Config") or [])),
                "containers": sorted(f'{c["Name"]} ({c["IPv4Address"].split("/")[0]})'
                                     for c in (net.get("Containers") or {}).values()),
            })
    return jsonify(images=rows("images"), volumes=rows("volume", "ls"), networks=networks)


@app.get("/api/events")
def events():
    until = int(time.time())
    found = rows("events", "--since", str(until - 3600), "--until", str(until),
                 "--filter", "type=container")
    # Health checks run commands inside containers all the time; they only add noise.
    useful = [e for e in found if not e.get("Action", "").startswith("exec_")]
    return jsonify(useful[-150:][::-1])


@app.get("/api/containers/<container_id>")
def details(container_id):
    find(container_id)
    item = json.loads(docker("inspect", container_id))[0]
    environment = []
    for entry in item["Config"].get("Env") or []:
        key, _, value = entry.partition("=")
        if any(word in key.upper() for word in SECRET_WORDS):
            value = "••••••"
        environment.append([key, value])
    return jsonify(
        name=item["Name"].lstrip("/"), image=item["Config"]["Image"],
        created=item["Created"], command=" ".join((item["Config"].get("Cmd") or [])),
        user=item["Config"].get("User") or "root",
        restart_policy=item["HostConfig"]["RestartPolicy"]["Name"],
        mounts=[f'{m.get("Name") or m.get("Source")} → {m["Destination"]}' for m in item["Mounts"]],
        environment=environment,
        health_log=[h.get("ExitCode") for h in ((item["State"].get("Health") or {}).get("Log") or [])],
    )


@app.get("/api/containers/<container_id>/logs")
def logs(container_id):
    find(container_id)
    lines = min(max(request.args.get("lines", 200, type=int), 10), 2000)
    done = subprocess.run(["docker", "logs", "--timestamps", "--tail", str(lines), container_id],
                          capture_output=True, text=True, errors="replace", timeout=30)
    return jsonify(logs="\n".join(sorted((done.stdout + done.stderr).splitlines())))


@app.post("/api/containers/<container_id>/<action>")
def act(container_id, action):
    item = find(container_id, managed=True)
    if action in ("start", "stop", "restart", "pause", "unpause"):
        docker(action, container_id, timeout=60)
    elif action == "crash":
        # Ends the main process from inside, as a real fault would; the restart policy repairs it.
        docker("exec", "-u", "0", container_id, "sh", "-c", "kill 1")
    else:
        raise Problem("Unknown action.", 404)
    app.logger.warning("action %s on %s by %s", action, item["name"], request.remote_addr)
    return jsonify(ok=True)


@app.post("/api/scale")
def scale():
    count = (request.get_json(silent=True) or {}).get("replicas")
    if type(count) is not int or not 1 <= count <= 6:
        raise Problem("Choose between 1 and 6 copies.")
    docker("compose", "-p", PROJECT, "--project-directory", PROJECT_DIR,
           "-f", f"{PROJECT_DIR}/compose.yaml", "up", "-d", "--no-deps", "--no-recreate",
           "--no-build", "--scale", f"backend={count}", "backend", timeout=120)
    app.logger.warning("backend scaled to %s by %s", count, request.remote_addr)
    return jsonify(ok=True)

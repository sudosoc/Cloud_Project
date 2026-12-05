# Security Awareness Exam Portal

CET 322 Introduction to Cloud Computing, course project "One Service, Four Ways" (Track D).

A bilingual (Arabic / English) exam portal with three roles, deployed as three containers.

## Features

| Role | Can do |
|---|---|
| Administrator | Detailed overview, full control of accounts (single or bulk), courses, enrollments and every quiz and result, activity log |
| Doctor | Overview and profile, course pages with announcements, quiz builder (multiple choice and true/false), scheduling, results with time taken, answer review, manual grading, answer-key correction, retakes, CSV export |
| Student | Overview and profile, own courses and quizzes only, timed attempts, grades page, answer review when the doctor allows it |

Per quiz the doctor chooses when the score appears (after submitting, after closing, or on
release), whether and when answers can be reviewed, and whether questions are shuffled.
The timer is enforced by the server and every answer is saved at once.

## Architecture

```mermaid
flowchart LR
    B[Browser on the host] -->|port 80| F
    subgraph vm[Ubuntu VM]
        F[frontend<br>Nginx] -->|/api, frontnet| A[backend<br>Flask + Gunicorn]
        A -->|backnet| D[(db<br>PostgreSQL)]
        D --- V[[volume db_data]]
    end
```

The frontend and the database share no network, so only the API can reach the data.

## Quick start (Ubuntu VM)

```bash
git clone https://github.com/sudosoc/Cloud_Project.git
cd Cloud_Project
sudo bash scripts/setup_vm.sh
```

Full instructions: [docs/stage1-vm.md](docs/stage1-vm.md).

## Docker manager

A second, separate Compose project gives a web interface to watch and control the containers:
[docs/docker-manager.md](docs/docker-manager.md).

## Layout

    database/    schema (database branch)
    backend/     REST API and its Dockerfile (backend branch)
    frontend/    interface, Nginx configuration and its Dockerfile (frontend branch)
    compose.yaml, scripts/   containers and operation (docker branch)
    manager/     Docker manager interface (docker-manager branch)
    docs/        instructions (docs branch)

## Branches

`main` holds the working system. Work on one part happens in its branch (`database`, `backend`,
`frontend`, `docker`, `docker-manager`, `docs`) and is merged into `main`.

## Security

Passwords are generated on the machine into `.env`, which Git ignores. Stored passwords are
hashed. All demonstration data is synthetic.

## Use of AI tools

An AI assistant (Claude) was used to help write the code, configuration and documentation.

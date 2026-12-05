# Docker manager image: a Flask app that talks to Docker through its command line.
FROM docker:cli AS cli

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv
RUN pip install --no-cache-dir "Flask>=3.1,<4" "gunicorn>=23,<24"
COPY --from=cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=cli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
COPY app.py ./
COPY static ./static

EXPOSE 9000
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --start-interval=1s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:9000/api/health', timeout=4)"

# One process with threads: the sign-in limiter lives in memory.
CMD ["gunicorn", "--bind", "0.0.0.0:9000", "--workers", "1", "--threads", "8", "--timeout", "150", "app:app"]

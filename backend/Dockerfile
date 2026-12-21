# TekTribe Trainer API — Fly.io container
# Build context: backend/  (fly deploy from backend/).
# Migrations run once per deploy via fly.toml release_command, not at process start.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependency layer first, so it is cached until requirements.txt changes.
COPY requirements.txt ./
RUN pip install -r requirements.txt

# App code + Alembic (script_location = alembic, prepend_sys_path = . in alembic.ini)
COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app

# Non-root runtime user
RUN groupadd --system app && useradd --system --gid app --home-dir /app --no-create-home app \
    && chown -R app:app /app
USER app

EXPOSE 8000

# Honors $PORT when the platform sets it; defaults to 8000 (matches fly.toml internal_port).
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]

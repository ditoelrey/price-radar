# The crawler, as a container, so the nightly schedule is the same thing on
# a laptop and on the server. Nothing here is specific to either.
FROM python:3.12-slim

# tzdata so CRAWL_AT means 02:00 where the shops are, not 02:00 UTC. curl is
# the healthcheck's only dependency.
RUN apt-get update \
 && apt-get install -y --no-install-recommends tzdata ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependencies first, so editing a parser does not reinstall httpx.
COPY pyproject.toml ./
RUN pip install --no-cache-dir ".[pipeline]" || true

COPY src ./src
COPY scripts ./scripts
RUN pip install --no-cache-dir ".[pipeline]"

ENV PYTHONPATH=/app/src \
    PYTHONUNBUFFERED=1 \
    RAW_ARCHIVE=/data/raw \
    MEDIA_ROOT=/data/media

# A crawl writes two things outside Postgres: the raw HTML archive, which is
# what lets a parser bug be diagnosed after the page has changed, and the
# product images.
VOLUME ["/data"]

ENTRYPOINT ["/bin/sh", "/app/scripts/nightly.sh"]

# PostgreSQL with PostGIS, built on the official PostgreSQL image because the
# official postgis/postgis images publish amd64 only; this builds natively on
# arm64 (Apple silicon) and amd64 alike.
#
# PGDG builds PostGIS against its newest PostgreSQL minor release, so the base
# tag and the PostGIS package are pinned together: an older base fails at
# runtime with "undefined symbol". Bump both at once.
FROM postgres:18.7

ARG POSTGIS_PACKAGE_VERSION=3.7.0+dfsg-1.pgdg13+2

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    "postgresql-${PG_MAJOR}-postgis-3=${POSTGIS_PACKAGE_VERSION}" \
    "postgresql-${PG_MAJOR}-postgis-3-scripts=${POSTGIS_PACKAGE_VERSION}" \
  && rm -rf /var/lib/apt/lists/*

# A fresh data directory gets the extension in POSTGRES_DB before any schema
# push; existing databases get it from the first PostGIS migration.
COPY initdb-postgis.sql /docker-entrypoint-initdb.d/10-postgis.sql

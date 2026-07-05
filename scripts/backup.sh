#!/usr/bin/env bash
# Sauvegarde quotidienne PostgreSQL (pg_dump) + snapshot MinIO (mc mirror).
# Prérequis: mc (MinIO client) configuré avec un alias "framecut" pointant
# vers l'instance MinIO, pg_dump disponible.
#
# Cron recommandé (03h30, après la purge de rétention à 03h00):
#   30 3 * * * BACKUP_DIR=/srv/framecut/backups /path/to/backup.sh >> /var/log/framecut-backup.log 2>&1

set -euo pipefail

: "${BACKUP_DIR:?BACKUP_DIR non défini}"
: "${DATABASE_URL:?DATABASE_URL non défini}"
: "${MINIO_ALIAS:=framecut}"
: "${MINIO_BUCKET:?MINIO_BUCKET non défini}"
: "${RETENTION_BACKUPS_DAYS:=14}"

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
DEST="${BACKUP_DIR}/${TIMESTAMP}"
mkdir -p "${DEST}"

echo "[backup] $(date -Iseconds) pg_dump → ${DEST}/postgres.dump"
pg_dump --format=custom --dbname="${DATABASE_URL}" --file="${DEST}/postgres.dump"

echo "[backup] $(date -Iseconds) mc mirror → ${DEST}/minio"
mc mirror --overwrite "${MINIO_ALIAS}/${MINIO_BUCKET}" "${DEST}/minio"

echo "[backup] $(date -Iseconds) purge sauvegardes > ${RETENTION_BACKUPS_DAYS}j"
find "${BACKUP_DIR}" -maxdepth 1 -mindepth 1 -type d -mtime "+${RETENTION_BACKUPS_DAYS}" -exec rm -rf {} \;

echo "[backup] $(date -Iseconds) terminé: ${DEST}"

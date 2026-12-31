#!/usr/bin/env bash
# Backup PostgreSQL da Jornada TC -> Oracle Cloud Object Storage (Always Free).
# Variáveis de ambiente (ex.: em /etc/jornada-backup.env, lido pelo cron):
#   PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD
#   OCI_NAMESPACE OCI_BUCKET OCI_PREFIX (pasto no bucket, ex.: backups/jornada)
# Requer: postgresql-client (pg_dump), oci-cli autenticado (~/.oci/config).
set -euo pipefail

: "${PGHOST:?falta PGHOST}"
: "${PGUSER:?falta PGUSER}"
: "${PGDATABASE:?falta PGDATABASE}"
: "${OCI_NAMESPACE:?falta OCI_NAMESPACE}"
: "${OCI_BUCKET:?falta OCI_BUCKET}"

PGPORT="${PGPORT:-5432}"
OCI_PREFIX="${OCI_PREFIX:-backups/jornada}"
DUMP_DIR="${DUMP_DIR:-/opt/backups/jornada}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TS="$(date +%Y%m%d-%H%M)"
FILE="jornada-${TS}.dump.gz"

mkdir -p "$DUMP_DIR"

echo "[$(date -Is)] dump $PGDATABASE em $PGHOST:$PGPORT"
PGPASSWORD="${PGPASSWORD:-}" pg_dump -Fc -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE" \
  | gzip -9 > "$DUMP_DIR/$FILE"

SIZE="$(du -h "$DUMP_DIR/$FILE" | cut -f1)"
echo "[$(date -Is)] enviando $FILE ($SIZE) para o bucket $OCI_BUCKET"
oci os object put \
  --namespace-name "$OCI_NAMESPACE" \
  --bucket-name "$OCI_BUCKET" \
  --file "$DUMP_DIR/$FILE" \
  --name "${OCI_PREFIX}/${FILE}" \
  --force

# Limpeza local (a nuvem retém os objetos; política de retenção pode ser criada no bucket)
find "$DUMP_DIR" -name 'jornada-*.dump.gz' -mtime "+$RETENTION_DAYS" -delete

echo "[$(date -Is)] backup concluído: ${OCI_PREFIX}/${FILE}"

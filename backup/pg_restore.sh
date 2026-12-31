#!/usr/bin/env bash
# Restaura um dump da Jornada TC a partir do Oracle Object Storage.
# Use em uma base de teste (não sobre a produção sem antes parar o app).
# Variáveis: OCI_NAMESPACE OCI_BUCKET OCI_PREFIX PGHOST PGUSER PGDATABASE
# Modo de uso:
#   ./pg_restore.sh list                 # lista backups no bucket
#   ./pg_restore.sh latest               # baixa o mais recente e restaura
#   ./pg_restore.sh jornada-20260131-0300.dump.gz
set -euo pipefail

: "${OCI_NAMESPACE:?falta OCI_NAMESPACE}"
: "${OCI_BUCKET:?falta OCI_BUCKET}"
: "${PGHOST:?falta PGHOST}"
: "${PGUSER:?falta PGUSER}"
: "${PGDATABASE:?falta PGDATABASE}"
OCI_PREFIX="${OCI_PREFIX:-backups/jornada}"
WORKDIR="${WORKDIR:-/tmp/jornada-restore}"
mkdir -p "$WORKDIR"

action="${1:-latest}"

if [ "$action" = "list" ]; then
  oci os object list --namespace-name "$OCI_NAMESPACE" --bucket-name "$OCI_BUCKET" \
    --prefix "$OCI_PREFIX/" --query 'data.objects[].name' --raw-output
  exit 0
fi

if [ "$action" = "latest" ]; then
  OBJ="$(oci os object list --namespace-name "$OCI_NAMESPACE" --bucket-name "$OCI_BUCKET" \
    --prefix "$OCI_PREFIX/" --query 'sort_by(data.objects, &timeModified)[-1].name' --raw-output | tr -d '"')"
else
  OBJ="${OCI_PREFIX}/$action"
fi

echo "Baixando $OBJ"
LOCAL="$WORKDIR/$(basename "$OBJ")"
oci os object get --namespace-name "$OCI_NAMESPACE" --bucket-name "$OCI_BUCKET" \
  --name "$OBJ" --file "$LOCAL" --force

echo "Descomprimindo e restaurando em $PGDATABASE"
gunzip -c "$LOCAL" > "$WORKDIR/last.dump"
# Cria a base se não existir (requer privilégio de criação no PGHOST)
psql -h "$PGHOST" -U "$PGUSER" -d postgres -tc "SELECT 1 FROM pg_database WHERE datname='$PGDATABASE'" \
  | grep -q 1 || createdb -h "$PGHOST" -U "$PGUSER" "$PGDATABASE"
pg_restore -h "$PGHOST" -U "$PGUSER" -d "$PGDATABASE" --clean --if-exists --no-owner --no-privileges "$WORKDIR/last.dump"

echo "Restauração concluída em $PGDATABASE."

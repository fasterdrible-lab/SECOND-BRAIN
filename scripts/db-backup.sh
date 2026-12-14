#!/usr/bin/env bash
# =============================================================
# Backup das tabelas sb_* (usuários, fragmentos, conversas).
#
#   bash scripts/db-backup.sh dev  [banco]   # banco LOCAL (padrão second_brain_dev) -> ./backups/
#   bash scripts/db-backup.sh prod --confirm # PRODUÇÃO (só leitura) -> /root/sb-db-backups/ NA VPS
#
# Produção: mysqldump --single-transaction (não trava nem altera dados). O arquivo fica
# na própria VPS — dados pessoais não são copiados para esta máquina. Mantém os 14 mais recentes.
# Cada backup gera um .sha256 ao lado, conferido pelo db-restore.sh.
# Restauração: bash scripts/db-restore.sh <arquivo.sql.gz> [banco_dev_ou_test]
# =============================================================
set -euo pipefail

TARGET="${1:-}"
TABLES="sb_users sb_fragments sb_conversations"
TS="$(date +%Y%m%d-%H%M%S)"
DUMP_OPTS="--single-transaction --no-tablespaces --set-gtid-purged=OFF --default-character-set=utf8mb4 --skip-dump-date"

case "$TARGET" in
  dev)
    DB="${2:-second_brain_dev}"
    [[ "$DB" =~ _(dev|test)$ ]] || { echo "RECUSADO: banco local deve terminar em _dev ou _test"; exit 2; }
    cd "$(git rev-parse --show-toplevel)"
    mkdir -p backups
    OUT="backups/$DB-$TS.sql.gz"
    docker exec -e MYSQL_PWD=sb_dev_local_only sb-dev-mysql \
      mysqldump -usb_dev $DUMP_OPTS "$DB" $TABLES | gzip > "$OUT"
    (cd backups && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256")
    echo "OK: $OUT ($(du -h "$OUT" | cut -f1))"
    ;;
  prod)
    [ "${2:-}" = "--confirm" ] || { echo "Backup de produção exige: bash scripts/db-backup.sh prod --confirm"; exit 2; }
    VPS_HOST="${VPS_HOST:-77.42.30.4}"
    # O ssh junta os argumentos num só texto: valores com espaço precisam de aspas para o shell remoto.
    ssh -o BatchMode=yes "root@$VPS_HOST" \
      "TS=$(printf %q "$TS") TABLES=$(printf %q "$TABLES") DUMP_OPTS=$(printf %q "$DUMP_OPTS") bash -s" <<'REMOTE'
set -euo pipefail
cd /srv/second-brain
set -a; . ./.env.local; set +a
DIR=/root/sb-db-backups
mkdir -p "$DIR"; chmod 700 "$DIR"
OUT="$DIR/sb-prod-$TS.sql.gz"
docker exec -e MYSQL_PWD="$MYSQL_PASSWORD" secondbrain-mysql \
  mysqldump -u"$MYSQL_USER" $DUMP_OPTS "$MYSQL_DATABASE" $TABLES | gzip > "$OUT"
chmod 600 "$OUT"
(cd "$DIR" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256")
gzip -t "$OUT"
ls -1t "$DIR"/sb-prod-*.sql.gz | tail -n +15 | while read -r f; do rm -f "$f" "$f.sha256"; done
echo "OK: $OUT ($(du -h "$OUT" | cut -f1)) — $(ls "$DIR"/sb-prod-*.sql.gz | wc -l) backups guardados"
REMOTE
    ;;
  *)
    echo "Uso: bash scripts/db-backup.sh dev [banco] | prod --confirm"; exit 1 ;;
esac

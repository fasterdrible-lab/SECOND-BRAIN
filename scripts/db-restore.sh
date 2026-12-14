#!/usr/bin/env bash
# =============================================================
# Restaura um backup gerado por db-backup.sh no MySQL LOCAL (container sb-dev-mysql).
#
#   bash scripts/db-restore.sh backups/arquivo.sql.gz [banco]   # padrão: second_brain_test
#
# Só aceita bancos locais terminados em _dev ou _test. Antes de restaurar, confere o
# .sha256 (se existir) e a integridade do gzip; arquivo corrompido é recusado sem tocar no banco.
# Restauração em PRODUÇÃO não é feita por este script — ver docs/DEV-ENVIRONMENT.md.
# =============================================================
set -euo pipefail

FILE="${1:-}"
DB="${2:-second_brain_test}"
[ -f "$FILE" ] || { echo "Uso: bash scripts/db-restore.sh <arquivo.sql.gz> [banco]"; exit 1; }
[[ "$DB" =~ _(dev|test)$ ]] || { echo "RECUSADO: só restaura em banco local terminado em _dev ou _test"; exit 2; }

if [ -f "$FILE.sha256" ]; then
  (cd "$(dirname "$FILE")" && sha256sum -c --quiet "$(basename "$FILE").sha256") \
    || { echo "RECUSADO: checksum não confere — backup alterado ou corrompido"; exit 3; }
  echo "checksum OK"
else
  echo "aviso: sem arquivo .sha256 — só a integridade do gzip será verificada"
fi
gzip -t "$FILE" 2>/dev/null || { echo "RECUSADO: arquivo gzip corrompido"; exit 3; }

gunzip -c "$FILE" | docker exec -i -e MYSQL_PWD=sb_dev_local_only sb-dev-mysql mysql -usb_dev --default-character-set=utf8mb4 "$DB"

docker exec -e MYSQL_PWD=sb_dev_local_only sb-dev-mysql mysql -usb_dev --default-character-set=utf8mb4 "$DB" -N -e \
  "SELECT CONCAT('restaurado em $DB: ', (SELECT COUNT(*) FROM sb_users), ' usuários, ', (SELECT COUNT(*) FROM sb_fragments), ' fragmentos, ', (SELECT COUNT(*) FROM sb_conversations), ' conversas')"

#!/usr/bin/env bash
# MySQL 每日全量备份脚本
# 用法：DATABASE_URL="mysql://user:pass@host:3306/testpilot" BACKUP_DIR="/var/backups/testpilot" bash scripts/backup-mysql.sh
# 建议 crontab：5 3 * * * cd /opt/testpilot && /bin/bash scripts/backup-mysql.sh >> /var/log/testpilot-backup.log 2>&1
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
DATABASE_URL="${DATABASE_URL:-}"

if [[ -z "$DATABASE_URL" ]]; then
  echo "[backup] 缺少 DATABASE_URL" >&2
  exit 1
fi

# 解析 mysql://user:pass@host:port/dbname?params
proto="${DATABASE_URL%%://*}"
if [[ "$proto" != "mysql" ]]; then
  echo "[backup] DATABASE_URL 不是 mysql:// 连接串" >&2
  exit 1
fi
rest="${DATABASE_URL#mysql://}"
creds="${rest%%@*}"
hostpart="${rest#*@}"
hostport="${hostpart%%/*}"
dbname="${hostpart#*/}"
dbname="${dbname%%\?*}"

if [[ "$creds" == *:* ]]; then
  db_user="${creds%%:*}"
  db_pass="${creds#*:}"
else
  db_user="$creds"
  db_pass=""
fi

db_host="${hostport%%:*}"
if [[ "$hostport" == *:* ]]; then
  db_port="${hostport##*:}"
else
  db_port="3306"
fi

mkdir -p "$BACKUP_DIR"
stamp="$(date +%Y%m%d-%H%M%S)"
target="${BACKUP_DIR}/testpilot-${stamp}.sql.gz"

export MYSQL_PWD="$db_pass"
mysqldump \
  --host="$db_host" \
  --port="$db_port" \
  --user="$db_user" \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  --default-character-set=utf8mb4 \
  --set-gtid-purged=OFF \
  "$dbname" | gzip -9 > "$target"

unset MYSQL_PWD

size="$(du -h "$target" | cut -f1)"
echo "[backup] 备份完成：${target}（${size}）"

# 清理过期备份
find "$BACKUP_DIR" -name 'testpilot-*.sql.gz' -type f -mtime "+${KEEP_DAYS}" -print -delete || true
echo "[backup] 已保留最近 ${KEEP_DAYS} 天备份"

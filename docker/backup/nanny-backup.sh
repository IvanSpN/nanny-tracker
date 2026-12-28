#!/usr/bin/env bash
# Бэкап базы: pg_dump -> restic -> rclone -> Google Диск. Инструкция: docker/backup/README.md
set -euo pipefail

NOT_CONFIGURED=3
DUMP_NAME=nanny-tracker.dump
LAST_SUCCESS=/config/last-success
LAST_CHECK=/config/last-check
WORK_DIR=

log() { echo "[$(date '+%F %T')] $*"; }
die() { log "ОШИБКА: $*" >&2; exit 1; }

cleanup() {
  if [ -n "$WORK_DIR" ]; then rm -rf -- "$WORK_DIR"; fi
}
trap cleanup EXIT

require_config() {
  if [ ! -s "$RESTIC_PASSWORD_FILE" ]; then
    log "Бэкап не настроен: запусти setup (docker/backup/README.md)" >&2
    exit "$NOT_CONFIGURED"
  fi
}

run_restic() { restic --retry-lock 10m "$@"; }

# rclone печатает ещё и адрес без /auth: открыть его — значит сорвать вход. Показываем только нужную ссылку.
show_login_link() {
  local line
  while IFS= read -r line; do
    if [[ $line =~ http://[^[:space:]]+/auth\?state=[^[:space:]]+ ]]; then
      printf '\nОткрой эту ссылку в браузере на своём компьютере и войди в Google:\n\n%s\n\nЖду вход...\n' "${BASH_REMATCH[0]}"
    elif [[ $line == Description:* ]]; then
      echo "$line"
    fi
  done
}

cmd_setup() {
  [ -t 0 ] || die "setup нужно запускать в интерактивном терминале"
  umask 077
  local client_id client_secret pass1 pass2 answer=y new="$RCLONE_CONFIG.new"

  if grep -qs '^token = {' "$RCLONE_CONFIG"; then
    read -rp "Google Диск уже подключён. Подключить заново? [y/N] " answer
  fi

  if [ "$answer" = y ] || [ "$answer" = Y ]; then
    read -rp "Client ID: " client_id
    read -rsp "Client secret (не отображается): " client_secret; echo
    [ -n "$client_id" ] && [ -n "$client_secret" ] || die "нужны и Client ID, и Client secret"
    # Рабочий конфиг заменяем только после успешного входа. stdout прячем: там ключ и токен.
    # drive.file: rclone видит только файлы, которые создал сам
    rm -f "$new"
    if ! RCLONE_CONFIG="$new" rclone config create gdrive drive \
        client_id="$client_id" client_secret="$client_secret" scope=drive.file >/dev/null 2> >(show_login_link >&2) ||
      ! grep -q '^token = {' "$new" ||
      ! RCLONE_CONFIG="$new" rclone lsd gdrive: >/dev/null; then
      rm -f "$new"
      die "Google Диск не подключился, запусти setup ещё раз"
    fi
    mv "$new" "$RCLONE_CONFIG"
    log "Google Диск подключён"
  fi

  if [ ! -s "$RESTIC_PASSWORD_FILE" ]; then
    echo "Пароль хранилища. Без него копии не открыть: сначала сохрани его в менеджере паролей."
    read -rsp "Пароль: " pass1; echo
    read -rsp "Ещё раз: " pass2; echo
    [ "$pass1" = "$pass2" ] || die "пароли не совпали"
    [ "${#pass1}" -ge 12 ] || die "пароль короче 12 символов"
    # В рабочий файл пароль попадает только после успешной проверки хранилища
    printf '%s\n' "$pass1" > "$RESTIC_PASSWORD_FILE.new"
  else
    cp "$RESTIC_PASSWORD_FILE" "$RESTIC_PASSWORD_FILE.new"
  fi

  local status=0
  restic --password-file "$RESTIC_PASSWORD_FILE.new" cat config >/dev/null || status=$?
  case "$status" in
    0) log "Хранилище уже есть, пароль подходит" ;;
    10) restic --password-file "$RESTIC_PASSWORD_FILE.new" init ;;
    12) rm -f "$RESTIC_PASSWORD_FILE.new"; die "хранилище уже есть, но пароль к нему не подходит" ;;
    *) rm -f "$RESTIC_PASSWORD_FILE.new"; die "хранилище недоступно (код restic $status)" ;;
  esac
  mv "$RESTIC_PASSWORD_FILE.new" "$RESTIC_PASSWORD_FILE"
  log "Готово. Сделай первую копию: backup nightly"
}

cmd_backup() {
  local kind=${1:-manual}
  case "$kind" in nightly | deploy | manual) ;; *) die "неизвестный вид копии: $kind" ;; esac
  require_config

  WORK_DIR=$(mktemp -d)
  log "Снимаю дамп базы $PGDATABASE ($kind)"
  # Без сжатия (-Z0), иначе restic не найдёт повторяющиеся куски; сожмёт он сам
  pg_dump -Fc -Z0 -f "$WORK_DIR/$DUMP_NAME"
  pg_restore --list "$WORK_DIR/$DUMP_NAME" >/dev/null

  # Одинаковые host и путь у всех копий: контейнеры и временные папки каждый раз разные
  (cd "$WORK_DIR" && run_restic backup --host nanny-tracker --tag "$kind" "$DUMP_NAME")
  touch "$LAST_SUCCESS"
  log "Копия отправлена"

  if [ "$kind" = nightly ]; then
    restic unlock
    run_restic forget --tag nightly --group-by tags --keep-daily 14 --keep-monthly 12
    run_restic forget --tag deploy --group-by tags --keep-last 10
    run_restic prune
    log "Старые копии удалены"
  fi
}

restore_into() {
  local snapshot=$1 target=$2
  WORK_DIR=$(mktemp -d)
  run_restic dump "$snapshot" "/$DUMP_NAME" > "$WORK_DIR/$DUMP_NAME"
  createdb --maintenance-db=postgres -T template0 "$target"
  pg_restore --no-owner --exit-on-error -d "$target" "$WORK_DIR/$DUMP_NAME"
}

count_rows() {
  psql -d "$1" -XAtq -v ON_ERROR_STOP=1 <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I;', schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
ORDER BY schemaname, tablename
\gexec
SQL
}

cmd_test() {
  require_config
  local target="${PGDATABASE}_restore_test"
  dropdb --maintenance-db=postgres --if-exists "$target"
  restore_into "${1:-latest}" "$target"
  echo
  echo "Строк в таблицах: рабочая база | копия"
  join -t '|' -a 1 -a 2 -e 'нет' -o 0,1.2,2.2 \
    <(count_rows "$PGDATABASE" | LC_ALL=C sort) <(count_rows "$target" | LC_ALL=C sort)
  dropdb --maintenance-db=postgres "$target"
  echo
  log "Копия восстанавливается. Проверочная база удалена"
}

cmd_restore() {
  require_config
  local snapshot=${1:-} answer stamp fresh old
  [ -n "$snapshot" ] || die "укажи снимок: restore latest или restore <ID из list>"
  stamp=$(date +%Y%m%d_%H%M%S)
  fresh="${PGDATABASE}_restored_$stamp"
  old="${PGDATABASE}_before_$stamp"

  echo "Рабочая база $PGDATABASE будет заменена копией $snapshot."
  echo "Текущая база не удаляется, а переименуется в $old."
  read -rp "Для подтверждения введи имя базы: " answer
  [ "$answer" = "$PGDATABASE" ] || die "отменено"

  restore_into "$snapshot" "$fresh"
  # Одна транзакция: либо поменялись обе базы, либо ни одной
  psql -d postgres -Xq -v ON_ERROR_STOP=1 -v db="$PGDATABASE" -v fresh="$fresh" -v old="$old" <<'SQL'
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :'db' \g /dev/null
BEGIN;
ALTER DATABASE :"db" RENAME TO :"old";
ALTER DATABASE :"fresh" RENAME TO :"db";
COMMIT;
SQL
  log "База восстановлена. Прежняя сохранена как $old"
}

cmd_check() {
  require_config
  run_restic check --read-data-subset=25%
  touch "$LAST_CHECK"
}

# Смотрим не на локальные отметки, а на сам Диск: так видно и удалённую папку, и отозванный доступ
cmd_verify() {
  require_config
  local snapshots newest age
  snapshots=$(run_restic snapshots --tag nightly --json) || die "Google Диск или хранилище недоступны"
  newest=$(jq -r 'map(.time) | max // empty' <<< "$snapshots")
  [ -n "$newest" ] || die "на Диске нет ночных копий"
  age=$((($(date +%s) - $(date -d "$newest" +%s)) / 3600))
  [ "$age" -lt 26 ] || die "последней ночной копии уже $age ч"
  [ -n "$(find "$LAST_CHECK" -mmin -11520 2>/dev/null)" ] || die "проверка целостности не проходила больше 8 дней"
  log "Бэкап в порядке: последней ночной копии $age ч"
}

command=${1:-cron}
shift || true
case "$command" in
  cron) exec crond -f -l 8 ;;
  setup) cmd_setup ;;
  backup) cmd_backup "$@" ;;
  list) require_config; run_restic snapshots ;;
  check) cmd_check ;;
  verify) cmd_verify ;;
  test) cmd_test "$@" ;;
  restore) cmd_restore "$@" ;;
  health) [ -n "$(find "$LAST_SUCCESS" -mmin -1560 2>/dev/null)" ] ;;
  *) die "команды: setup, backup, list, check, verify, test, restore" ;;
esac

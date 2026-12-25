FROM alpine:3.22

# Мажорная версия postgresql-client должна совпадать с postgres в docker-compose.yml
RUN apk add --no-cache bash coreutils jq postgresql16-client rclone restic tzdata

COPY nanny-backup.sh /usr/local/bin/nanny-backup
COPY crontab /etc/crontabs/root
RUN chmod 755 /usr/local/bin/nanny-backup && chmod 600 /etc/crontabs/root

ENTRYPOINT ["nanny-backup"]
CMD ["cron"]

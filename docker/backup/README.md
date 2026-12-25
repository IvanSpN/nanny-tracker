# Бэкап базы на Google Диск

Контейнер `backup` снимает дамп PostgreSQL и через restic и rclone кладёт его в папку `nanny-tracker-backup` на Google Диске. Копии зашифрованы.

| Когда | Что | Сколько хранится |
| --- | --- | --- |
| Каждую ночь в 03:30 (Астана) | `nightly` | 14 дней и по одной за 12 месяцев |
| При деплое, перед миграциями | `deploy` | 10 последних |
| Воскресенье, 04:30 | проверка целостности | — |

Если копия перед миграциями не удалась, деплой останавливается. Пока бэкап не настроен, деплой идёт с предупреждением.

## Настройка (один раз)

### 1. Ключ Google

Общий ключ rclone отключают в 2026 году, поэтому нужен свой. В [Google Cloud Console](https://console.cloud.google.com/), под тем аккаунтом, на чей Диск пойдут копии:

1. Создай проект и включи в нём **Google Drive API**.
2. В **Google Auth Platform** заполни экран согласия, тип аудитории — **External**.
3. **Audience → Publish app**, статус должен стать **In production**. В статусе Testing доступ пропадёт через 7 дней, и бэкапы остановятся.
4. **Clients → Create client → Desktop app**. Сохрани Client ID и Client secret в менеджере паролей.

Этот ключ не удаляй: файлы на Диске доступны только через него.

### 2. rclone на своём компьютере

Нужен один раз, для входа в Google:

```powershell
winget install Rclone.Rclone
```

### 3. Подключение на сервере

После деплоя, по SSH:

```bash
cd ~/apps/nanny-tracker
docker compose run --rm backup setup
```

Скрипт спросит Client ID и secret, покажет команду `rclone authorize …` для твоего компьютера, примет её результат и попросит придумать пароль хранилища. **Сначала сохрани пароль в менеджере паролей:** без него копии не открыть. Команда `rclone authorize` содержит secret, никому её не пересылай.

### 4. Первая копия и проверка

```bash
docker compose run --rm backup backup nightly
docker compose run --rm backup test
```

`test` восстанавливает копию в отдельную базу, сравнивает число строк с рабочей и удаляет проверочную базу. Повторяй раз в пару месяцев.

## Команды

Все запускаются так: `docker compose run --rm backup <команда>`.

- `list` — список копий
- `backup` — сделать копию сейчас (такие ручные копии сами не удаляются)
- `check` — проверить целостность
- `test [ID]` — пробное восстановление
- `restore <ID или latest>` — заменить рабочую базу копией

Работает ли бэкап: `docker compose ps backup`. `healthy` — за последние 26 часов копия была, `unhealthy` — не было. Подробности: `docker compose logs backup`. Уведомлений об ошибках нет.

## Восстановление

```bash
docker compose stop backend
docker compose run --rm backup list
docker compose run --rm backup restore <ID>
docker compose start backend
```

Прежняя база не удаляется, а переименовывается в `<имя>_before_<дата>`. Когда убедишься, что всё в порядке, удали её через pgAdmin.

**Новый сервер:** подними `postgres`, выполни `setup` с тем же Client ID и тем же паролем, затем `restore latest`.

Папку на Диске не правь и не чисти руками: копии можно повредить.

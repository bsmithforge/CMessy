# Running CMessy

CMessy is still being built, so there is no published image yet and nothing to use beyond a start screen. These steps work today and will stay the same.

## Start

You need Docker. From a copy of this repository:

```sh
docker compose up -d --build
```

Then open http://localhost:3000. If that port is taken, choose another with `PORT=8080 docker compose up -d --build`.

Everything you add is kept in a Docker volume called `data`, separate from the app, so replacing the app never touches it.

## Settings

All of them are optional.

| Setting | Default | Use |
|---|---|---|
| `APP_URL` | None | The public address, such as `https://things.example.com` |
| `PORT` | `3000` | The port to open in your browser |
| `DATA_DIR` | `/data` in the container, `data` elsewhere | Where the database, uploads and backups live |
| `APP_SECRET` | Made on first start and kept in the data folder | Protects sign-ins and stored keys. At least 32 characters |

If a setting is wrong, CMessy doesn't start, and the log lists every problem. To see the log:

```sh
docker compose logs cmessy
```

## Back up

This works while CMessy is running:

```sh
docker compose exec cmessy cmessy backup
```

It prints the name of the backup, such as `2026-12-15-193012`. The backup is a folder with the database, the uploads and the app secret. It is still on the same disk as everything else, so copy it somewhere safe, starting with your own home folder:

```sh
docker compose cp cmessy:/data/backups/2026-12-15-193012 ~/
```

Keep it as safe as a password, because it holds everyone's details and the secret. If you set `APP_SECRET` yourself, keep a copy of that too.

## Restore

Stop CMessy, restore by name, and start it again:

```sh
docker compose stop
docker compose run --rm cmessy restore 2026-12-15-193012
docker compose up -d
```

What was there before is set aside, not deleted. The command prints where.

**On another computer, or after losing the volume,** use this as the second step instead. It hands your copy to the container:

```sh
docker compose run --rm -v ~/2026-12-15-193012:/backup:ro cmessy restore /backup
```

## Update

```sh
git pull
docker compose up -d --build
```

If the new version changes the database, CMessy first saves a copy of it in `/data/backups`, and keeps the newest three. If the update fails, nothing is changed.

To go back to an older version, use the copy made before the update. An older CMessy refuses a database that a newer one has changed:

```sh
docker compose stop
docker compose run --rm cmessy restore before-update-2026-12-15-193012.db
```

## When it won't start

CMessy stops with an explanation instead of risking your data. The log says what to do when:

- the database is damaged
- the database is missing, but other parts of an install are still there
- the database was made by a newer version
- another copy of CMessy is using the same data folder

It also warns you if no volume is attached, because everything would then be lost with the container.

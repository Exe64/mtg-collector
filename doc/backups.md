# Backups

Critical data (accounts, collections, snapshots, wishlists, decks) lives in
the `pgdata` volume. `cards` and `sets` can be rebuilt from Scryfall, the rest
cannot: back it up.

## Backup script

[`deploy/backup-db.sh`](../deploy/backup-db.sh) takes a compressed `pg_dump`,
rotates old dumps, optionally encrypts them (AES256 with gpg) and copies them
off the machine with rclone.

```bash
# Manual run
./deploy/backup-db.sh

# Daily at 02:00 (host crontab)
0 2 * * * /opt/mtg-collector/deploy/backup-db.sh >> /var/log/mtg-backup.log 2>&1
```

Variables, read from the app's `.env` or the cron environment:

| Variable | Default | Role |
|---|---|---|
| `MTG_BACKUP_DIR` | `<app dir>-backups` | Where dumps are written. Also mounted read-only in the backend so Administration shows the last backup: for that, set it in the app's `.env` (see below) |
| `MTG_BACKUP_KEEP` | `14` | Number of dumps kept |
| `MTG_BACKUP_PASSPHRASE_FILE` | none | File (chmod 600) holding the encryption passphrase. When set, dumps are `.sql.gz.gpg` |
| `MTG_RCLONE_REMOTE` | none | rclone target for the off-site copy, e.g. `gdrive:mtg-backups` |
| `MTG_HEALTHCHECK_URL` | none | Dead-man's-switch pinged on start, success and failure |

### Off-site copy to Google Drive

Install rclone, run `rclone authorize "drive"` on a machine with a browser,
paste the token into `rclone config` on the server, then set
`MTG_RCLONE_REMOTE=gdrive:mtg-backups`.

## Restore drill

[`deploy/verify-backup.sh`](../deploy/verify-backup.sh) restores the latest
dump into a **throwaway** PostgreSQL container, without touching production.
It fails when:

- the dump cannot be decrypted or decompressed, or any SQL statement fails
  during the restore;
- one of the tables that cannot be rebuilt (`users`, `collection_entries`,
  `collection_snapshots`, `wishlist`, `decks`) is missing;
- a table holds fewer rows than production allows for. Production is only
  read (row counts). Because the dump is a few hours old, up to 20 % of the
  rows may be missing (`MTG_VERIFY_TOLERANCE`, rounded in favour of the
  dump on small tables); a table that has rows in production can never be
  empty in the dump. When production cannot be read, the comparison is
  skipped and the result says so.

```bash
./deploy/verify-backup.sh            # latest dump
./deploy/verify-backup.sh <dump>     # a specific one: result printed, not recorded

# Weekly, Sunday at 03:00 (host crontab, next to the backup line)
0 3 * * 0 /opt/mtg-collector/deploy/verify-backup.sh >> /var/log/mtg-backup.log 2>&1
```

The exit code is 0 when the dump is restorable and consistent, 1 otherwise.
The result of a drill on the latest dump is written to `restore-test.json`
in the backup directory, which **Administration** displays: date, outcome
and what was checked or why it failed. It also flags a last backup older
than 48 hours and a last drill older than 8 days, the signs that a cron line
stopped running.

Checking an older dump by hand compares it with today's production: raise
`MTG_VERIFY_TOLERANCE` for it (`100` skips the row comparison).

> **Administration only sees the backup directory named in the app's `.env`.**
> The scripts default to `<app dir>-backups`, but Docker Compose mounts
> `./backups` in the backend when `MTG_BACKUP_DIR` is absent from `.env`.
> Set `MTG_BACKUP_DIR` there (not only in the crontab) and recreate the
> backend (`docker compose up -d backend`); otherwise Administration keeps
> showing "no backup" and "never run", and none of the warnings can appear.

## Restore

```bash
# Plain dump
gunzip -c <dump>.sql.gz | docker compose exec -T postgres psql -U <DB_USER> magic_collection

# Encrypted dump
gpg --batch --passphrase-file <file> -d <dump>.sql.gz.gpg | gunzip | docker compose exec -T postgres psql -U <DB_USER> magic_collection
```

The script prints the exact command for each dump it creates.

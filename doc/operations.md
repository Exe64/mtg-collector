# Operations

## Scheduled jobs

The backend schedules its own jobs (no host cron needed):

| When (UTC) | Job | What it does |
|---|---|---|
| Every 12 h (00:00, 12:00), configurable in Administration | Price job | Refreshes prices from Scryfall (Cardmarket EUR), takes collection and set snapshots, evaluates price alerts, purges expired tokens |
| Sunday 04:00 | Weekly sync | `sync:bulk` then French names |
| Daily 05:30 | EDHREC cache | Warms the commander data cache |
| Daily 06:15 | Update check | Looks for a newer GitHub Release, see [updating](updating.md) |
| Monday 07:00 | Weekly report | One notification per account: collection value, change over the week, market effect, biggest rise and fall. Also sent to the account's Discord webhook. Each user can turn it off, or ask for it at once, on the Alerts page |

Between two syncs, new cards enter the database lazily when someone adds them.

## Manual commands

```bash
# Run the price job now
docker compose exec backend npm run job:daily

# Reload the card catalogue
docker compose exec backend npm run sync:bulk
docker compose exec backend npm run sync:fr

# Backend tests
docker compose exec backend npm test
```

The same actions (bulk sync, price update, cache flush) are available as
buttons in **Administration**, which also shows database and Redis status,
the last syncs and the last backup.

## Job tracking

The result of every job run is stored in the database (table `job_status`):
last start, last success with its report, last failure with its message.
**Administration** reads it, so the state survives a restart.

- When a job fails, every administrator gets a notification in the bell and,
  if they set one on the Alerts page, on their Discord webhook. One
  notification per failure streak: a job that keeps failing during an outage
  does not notify again until it has succeeded once.
- At startup, if the last start of the price job is older than one period
  (12 h by default), it runs once to catch up.

## Passwords

Each user changes their password on the **Security** page: current password,
plus a code from their authenticator app (or a backup code) when two-factor
authentication is on. Their other devices are signed out; a device that is
already open keeps working until its access token expires (30 minutes at most).

Lost password, or lost phone with no backup code left:

```bash
docker compose exec backend npm run user:reset-password -- someone@example.com
```

The command prints a temporary password, turns two-factor authentication off
for that account and closes all its sessions. Sign in with the temporary
password, then change it on the Security page and turn two-factor
authentication back on.

## Checking a running instance

[`deploy/check-stack.sh`](../deploy/check-stack.sh) checks an instance the way
a browser reaches it, so through nginx and any proxy in front of it: API
health, security and cache headers, and, when an account is given, sign-in,
the session cookie and the upload of a 2 MB CSV as a preview (nothing is
imported).

```bash
# After a deployment, through the public address (Traefik included)
MTG_CHECK_EMAIL=you@example.com MTG_CHECK_PASSWORD='...' \
  ./deploy/check-stack.sh https://mtg.example.com
```

The account must not use two-factor authentication. CI runs the same script
against the two images it builds.

## Monitoring

If `HEALTHCHECK_PRICE_URL` points to a [healthchecks.io](https://healthchecks.io)
check (or any compatible endpoint), the price job pings start, success and
failure, so you get an alert when it **stops running**. No-op when empty.

## Logs

```bash
docker compose logs -f backend
```

Logs are JSON (pino); set `LOG_LEVEL=debug` in `.env` for more detail.

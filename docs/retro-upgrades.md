# Mastodon retro upgrades with Docker Swarm

Prepared for the `mastodon` stack on 2026-12-03. Upgrade the existing
4.7.6 installation to 4.7.7 first, verify it, then schedule the 5.0.0 migration.
Both retro branches retain the media proxy limit of 1,200 requests per
10 minutes and publish separate web and streaming images.

| Release | Git branch | Web and Sidekiq image | Streaming image |
| --- | --- | --- | --- |
| 4.7.7 | `retro-ui-4.7.7` | `ghcr.io/nyanshell/mastodon-retro:4.7.7-retro` | `ghcr.io/nyanshell/mastodon-retro-streaming:4.7.7-retro` |
| 5.0.0 | `retro-ui-5.0.0` | `ghcr.io/nyanshell/mastodon-retro:5.0.0-retro` | `ghcr.io/nyanshell/mastodon-retro-streaming:5.0.0-retro` |

These are build targets, not a claim that the images have already been
published. Neither new branch updates the shared `latest` tag. Always deploy
the explicit release tag so a routine redeploy cannot select the other release.

## Publish the images

From the development checkout:

```bash
git push -u origin retro-ui-4.7.7
git push -u origin retro-ui-5.0.0
```

Wait for **Build retro container images** to succeed for each branch,
including both architectures and both manifest jobs. Check the published tags:

```bash
docker buildx imagetools inspect ghcr.io/nyanshell/mastodon-retro:4.7.7-retro
docker buildx imagetools inspect ghcr.io/nyanshell/mastodon-retro-streaming:4.7.7-retro
docker buildx imagetools inspect ghcr.io/nyanshell/mastodon-retro:5.0.0-retro
docker buildx imagetools inspect ghcr.io/nyanshell/mastodon-retro-streaming:5.0.0-retro
```

If the packages are private, run `docker login ghcr.io` on the Swarm manager
using an account/token with package read access. The deploy commands below
forward that login with `--with-registry-auth`.

## Prepare the server and backups

Run stack/service commands on a Swarm manager, from the directory containing
your existing production `docker-compose.yml` and `.env.production`. Copy
the two files from this repository's `deploy/` directory into a `deploy/`
directory there. They override only the three application images.
Keep your production ports, mounts, networks, secrets, placement constraints,
and replica counts. Do not replace your production file with upstream's
example Compose file or create another stack with the same data directories.

Inspect the current services and save their image digests:

```bash
docker stack services mastodon
docker stack ps mastodon --no-trunc
docker service inspect --format '{{.Spec.Name}} {{.Spec.TaskTemplate.ContainerSpec.Image}}' \
  mastodon_web mastodon_sidekiq mastodon_streaming mastodon_db mastodon_redis
docker network ls --filter label=com.docker.stack.namespace=mastodon
```

Before each upgrade, back up the PostgreSQL database, Redis persistence,
uploaded media or object storage, and production configuration (including
encryption keys). Store backups outside the checkout and restrict access to
them. For a database hosted by `mastodon_db`, first find its node:

```bash
docker service ps mastodon_db
```

On that node, use the actual database name from your production configuration
and a PostgreSQL role allowed to back it up. This example assumes that role
is `postgres` and the database is `mastodon_production`. Set `backup_dir` to
your backup location outside the checkout:

```bash
umask 077
backup_dir="/path/to/backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$backup_dir"
db_container=$(docker ps -q --filter label=com.docker.swarm.service.name=mastodon_db)
test -n "$db_container" || exit 1
docker exec "$db_container" pg_dump -Fc -U postgres mastodon_production \
  > "$backup_dir/mastodon.dump" || exit 1
test -s "$backup_dir/mastodon.dump" || exit 1
docker exec -i "$db_container" pg_restore --list \
  < "$backup_dir/mastodon.dump" > "$backup_dir/mastodon.contents" || exit 1
```

Check that there is exactly one running database container before using this
example. If PostgreSQL is external, use its backup mechanism instead. A readable
dump index is only a first check; verify restoration to a separate database
before the 5.0 migration. Copy `.env.production`, the Compose file, and overlays
into your protected backup on the manager. Use your existing Redis and media
backup procedure; do not copy live PostgreSQL data files as a substitute for
`pg_dump`.

## Upgrade from 4.7.6 to 4.7.7

Upstream's [4.7.7 release notes](https://github.com/mastodon/mastodon/releases/tag/v4.7.7)
require restarting the Docker application processes, with no database
migrations or external dependency changes from 4.7.6. The release includes
an LD-Signature verification fix.

After the image build and backup, deploy the image overlay:

```bash
docker stack deploy --with-registry-auth --resolve-image always \
  -c docker-compose.yml -c deploy/retro-4.7.7.yml mastodon
```

Wait for all three application services to finish updating:

```bash
docker stack services mastodon
docker stack ps mastodon --no-trunc
docker service logs --tail 100 mastodon_web
docker service logs --tail 100 mastodon_sidekiq
docker service logs --tail 100 mastodon_streaming
```

Confirm the expected replica counts, image tags/digests, and absence of failed
tasks or a paused update. Check login, posting, media, notifications, and live
timeline updates in a browser. The visible version may include `+retro.2010`.

Use the same overlay on subsequent deploys; deploying the base file alone
would restore its old image references. The `--resolve-image always` flag
queries the registry during deployment, not continuously during operation.
[Docker stack deploy reference](https://docs.docker.com/reference/cli/docker/stack/deploy/).

If this patch upgrade fails, deploy a copy of the overlay using the recorded
4.7.6 web and streaming digests. Because this upgrade has no schema migration,
an application image rollback does not require a database downgrade.

## Prepare the 5.0 migration

The [5.0.0 release notes](https://github.com/mastodon/mastodon/releases/tag/v5.0.0)
require **Redis 7.2 or newer**, **PostgreSQL 14 or newer**, Ruby 4.0, and
Node 24 or newer. The retro Docker images supply Ruby, Node, and compiled
assets. Check your database and Redis separately; an old cached `redis:7-alpine`
image does not prove the running server meets the requirement.

On the nodes running those containers:

```bash
redis_container=$(docker ps -q --filter label=com.docker.swarm.service.name=mastodon_redis)
test -n "$redis_container" || exit 1
docker exec "$redis_container" redis-server --version

db_container=$(docker ps -q --filter label=com.docker.swarm.service.name=mastodon_db)
test -n "$db_container" || exit 1
docker exec "$db_container" psql -U postgres -d postgres -Atc 'SHOW server_version;'
```

If Redis needs upgrading, do that as a separate change while still running
4.7.7, using a supported Redis image at least 7.2 and preserving the existing
persistence mount and configuration. Verify the actual running version and
application health before continuing. Keep PostgreSQL on its existing major
version if it already meets the minimum.

Take a fresh backup and rehearse against a separate restored database before
production. Use a maintenance window for this single-user instance; the
upstream migration ordering supports rolling upgrades from 4.7, but a single
replica may still have brief interruptions.

The 5.0 retro port uses the new composer and navigation underneath the retro
header, sidebar, and palette. Verify replies, quotes, draft switching, search,
and mobile navigation in the rehearsal as well as posting and federation.

## Run the 5.0 pre-deployment migrations

Keep the production services on 4.7.7 for this step. Run the migration using
the **5.0.0-retro** web image, connected to the existing stack networks.
This uses a one-shot Swarm service, so an attachable overlay is not required.
[Docker service create reference](https://docs.docker.com/reference/cli/docker/service/create/).

The examples assume network names `mastodon_internal_network` and
`mastodon_external_network`. Replace them with the networks found above.
The migration service must receive the same effective database, Redis,
encryption, and storage settings as `mastodon_web`. The env file does not
include any overrides in the Compose `environment:` section: add matching
`--env` flags, and any required `--secret`, `--config`, or mounts. Do not paste
credentials into logs or this guide. Database and Redis hostnames must resolve
on the selected networks, rather than refer to `localhost`.

```bash
docker service create --name mastodon_migrate_500_pre \
  --replicas 1 --restart-condition none --no-healthcheck \
  --with-registry-auth \
  --network mastodon_internal_network \
  --network mastodon_external_network \
  --env-file .env.production \
  --env RAILS_ENV=production \
  --env SKIP_POST_DEPLOYMENT_MIGRATIONS=true \
  ghcr.io/nyanshell/mastodon-retro:5.0.0-retro \
  bundle exec rails db:migrate

docker service ps --no-trunc mastodon_migrate_500_pre
docker service logs --tail 200 mastodon_migrate_500_pre
```

Creating a service is asynchronous and does not mean migrations succeeded.
Wait for the task to complete, then inspect its exit code:

```bash
pre_task=$(docker service ps -q --no-trunc mastodon_migrate_500_pre | head -n 1)
docker inspect --type task \
  --format '{{.Status.State}} exit={{.Status.ContainerStatus.ExitCode}} error={{.Status.Err}}' \
  "$pre_task"
```

Proceed only when this reports `complete exit=0` and the logs show no failure.
A failed, rejected, or still-running task is not success. If it fails, leave
4.7.7 running and diagnose before retrying; do not start concurrent migrations.
After success, remove only the finished migration service:

```bash
docker service rm mastodon_migrate_500_pre
```

## Deploy 5.0 and run the post-deployment migrations

```bash
docker stack deploy --with-registry-auth --resolve-image always \
  -c docker-compose.yml -c deploy/retro-5.0.0.yml mastodon

docker stack services mastodon
docker stack ps mastodon --no-trunc
docker service logs --tail 100 mastodon_web
docker service logs --tail 100 mastodon_sidekiq
docker service logs --tail 100 mastodon_streaming
```

Wait until **every running web, Sidekiq, and streaming task is on 5.0.0-retro**
and healthy. Do not proceed with old application tasks still running or an
update paused. Then run the second migration pass with the same environment,
network, secret, and mount adjustments used for the first. Explicitly unset
`SKIP_POST_DEPLOYMENT_MIGRATIONS`: Mastodon checks whether it exists, so even
the string `false` would skip the post-deployment migrations.

```bash
docker service create --name mastodon_migrate_500_post \
  --replicas 1 --restart-condition none --no-healthcheck \
  --with-registry-auth \
  --network mastodon_internal_network \
  --network mastodon_external_network \
  --env-file .env.production \
  --env RAILS_ENV=production \
  ghcr.io/nyanshell/mastodon-retro:5.0.0-retro \
  env -u SKIP_POST_DEPLOYMENT_MIGRATIONS bundle exec rails db:migrate

docker service ps --no-trunc mastodon_migrate_500_post
docker service logs --tail 200 mastodon_migrate_500_post
```

Wait for completion, and require a successful exit before cleaning up:

```bash
post_task=$(docker service ps -q --no-trunc mastodon_migrate_500_post | head -n 1)
docker inspect --type task \
  --format '{{.Status.State}} exit={{.Status.ContainerStatus.ExitCode}} error={{.Status.Err}}' \
  "$post_task"
# Only after complete exit=0:
docker service rm mastodon_migrate_500_post
```

Check the admin Server Health page, a remote media gallery, posting/replying,
uploads, notifications, streaming, and federation. If you use relays, review
their settings and your account's sharing preferences after the migration.
Continue using the 5.0 overlay for future redeploys.

## Recover from a failed 5.0 migration

Before the post-deployment pass, the pre-migration ordering is intended to
allow 4.7 to remain operational. If the 5.0 rollout fails at that stage, retain
the database and return all application services to the recorded 4.7.7 image
digests while investigating; verify health before reopening the instance.

After post-deployment migrations have begun, **do not simply redeploy 4.7.7**.
The migration `20261016161747_remove_private_key_from_accounts.rb` removes a
column used by older code; recreating the column cannot restore its values.
The relay backfill also changes existing data. See the migrations under
`db/post_migrate/` on the 5.0 branch.

If recovery requires returning to 4.7, stop application writers and migration
jobs, restore the verified pre-upgrade database and matching Redis/media state,
restore the saved configuration and 4.7.7 image digests, and validate before
reopening traffic. This loses writes made since that backup. Do not use an
automatic image rollback as a substitute for database recovery.

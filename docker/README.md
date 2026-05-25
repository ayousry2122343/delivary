# Docker Setup

## Option 1: Local Dev (infrastructure only)

Start databases, run apps locally with hot-reload:

```bash
make infra-up        # Start PostgreSQL, Redis, MeiliSearch, MinIO
make api-dev         # In terminal 1 — API on :3000
make admin-web       # In terminal 2 — Admin on :3100
make customer-web    # In terminal 3 — Customer on :3200
```

## Option 2: Full Stack (production-like)

Run everything in Docker with nginx gateway:

```bash
cp docker/.env.example docker/.env
make up              # Build + start all containers
```

Access:
| URL | Service |
|-----|---------|
| http://localhost | Customer Web App |
| http://localhost/admin/ | Admin Dashboard |
| http://localhost/api/ | Backend API |
| http://localhost:9001 | MinIO Console |

## Services

| Service | Port | Default Credentials |
|---------|------|---------------------|
| PostgreSQL (PostGIS) | 5432 | delivary / delivary_dev_pass |
| Redis | 6379 | password: delivary_redis_pass |
| MeiliSearch | 7700 | master key: delivary_meili_dev_key_change_me |
| MinIO API | 9000 | delivary / delivary_minio_pass |
| MinIO Console | 9001 | (browse at http://localhost:9001) |

## Commands

```bash
make up              # Start full stack
make down            # Stop full stack
make logs            # Tail all logs
make infra-up        # Infrastructure only
make infra-down      # Stop infrastructure
make infra-reset     # Delete all data (destructive)
```

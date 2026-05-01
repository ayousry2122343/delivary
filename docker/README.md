# Local Infrastructure

Run with:

```bash
cp docker/.env.example docker/.env
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
```

Services:
| Service | Port | Default Credentials |
|---------|------|---------------------|
| PostgreSQL (PostGIS) | 5432 | delivary / delivary_dev_pass |
| Redis | 6379 | password: delivary_redis_pass |
| MeiliSearch | 7700 | master key: delivary_meili_dev_key_change_me |
| MinIO API | 9000 | delivary / delivary_minio_pass |
| MinIO Console | 9001 | (browse at http://localhost:9001) |

Stop with:
```bash
docker compose -f docker/docker-compose.yml down
```

Reset (deletes data):
```bash
docker compose -f docker/docker-compose.yml down -v
rm -rf docker/volumes/*
```

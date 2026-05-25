.PHONY: help install infra-up infra-down infra-reset api-dev api-test seed admin-web customer-web format lint test type-check build clean up down logs

help:
	@echo "Delivary — Available targets:"
	@echo ""
	@echo "  Setup:"
	@echo "    install         Install all dependencies"
	@echo ""
	@echo "  Infrastructure (Docker Compose):"
	@echo "    infra-up        Start postgres, redis, meilisearch, minio"
	@echo "    infra-down      Stop infrastructure"
	@echo "    infra-reset     Stop and DELETE all volumes (destructive)"
	@echo ""
	@echo "  Full Stack (Docker, production-like):"
	@echo "    up              Build and start all services (gateway on :80)"
	@echo "    down            Stop all services"
	@echo "    logs            Tail logs from all services"
	@echo ""
	@echo "  Backend:"
	@echo "    api-dev         Run backend in watch mode (port 3000)"
	@echo "    api-test        Run backend tests"
	@echo "    seed            Seed database with test data"
	@echo ""
	@echo "  Frontends:"
	@echo "    admin-web       Run admin dashboard (port 3100)"
	@echo "    customer-web    Run customer site (port 3200)"
	@echo ""
	@echo "  Quality:"
	@echo "    format          Run prettier on all files"
	@echo "    lint            Run lint on all packages"
	@echo "    test            Run all tests"
	@echo "    type-check      Type-check all TypeScript packages"
	@echo "    build           Build all packages"
	@echo ""
	@echo "  Cleanup:"
	@echo "    clean           Remove build artifacts and node_modules"

install:
	pnpm install

infra-up:
	docker compose -f docker/docker-compose.dev.yml up -d
	@echo "Waiting for services to be healthy..."
	@sleep 5
	@docker compose -f docker/docker-compose.dev.yml ps

infra-down:
	docker compose -f docker/docker-compose.dev.yml down

infra-reset:
	docker compose -f docker/docker-compose.dev.yml down -v
	rm -rf docker/volumes/*
	@echo "All volumes deleted. Run 'make infra-up' to restart."

api-dev:
	pnpm --filter @delivary/api start:dev

api-test:
	pnpm --filter @delivary/api test

seed:
	pnpm --filter @delivary/api seed

admin-web:
	@if [ ! -f apps/admin-web/.env ]; then cp apps/admin-web/.env.example apps/admin-web/.env; fi
	pnpm --filter @delivary/admin-web dev

customer-web:
	@if [ ! -f apps/customer-web/.env ]; then cp apps/customer-web/.env.example apps/customer-web/.env; fi
	pnpm --filter @delivary/customer-web dev

format:
	pnpm format

lint:
	pnpm lint

test:
	pnpm test

type-check:
	pnpm --filter @delivary/api run type-check
	pnpm --filter @delivary/admin-web run build
	pnpm --filter @delivary/customer-web run build

build:
	pnpm -r --filter "./packages/*" build
	pnpm --filter @delivary/admin-web build
	pnpm --filter @delivary/customer-web build

clean:
	find . -name "node_modules" -type d -prune -exec rm -rf {} +
	find . -name "dist" -type d -prune -exec rm -rf {} +
	find . -name ".dart_tool" -type d -prune -exec rm -rf {} +
	find . -name "build" -type d -prune -exec rm -rf {} +

# ── Full Stack Docker (production-like) ──

up:
	docker compose -f docker/docker-compose.full.yml up -d --build
	@echo ""
	@echo "Full stack running:"
	@echo "  Customer App: http://localhost"
	@echo "  Admin Panel:  http://localhost/admin/"
	@echo "  API:          http://localhost/api/"
	@echo "  MinIO Console: http://localhost:9001"

down:
	docker compose -f docker/docker-compose.full.yml down

logs:
	docker compose -f docker/docker-compose.full.yml logs -f

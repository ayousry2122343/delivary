.PHONY: help install infra-up infra-down infra-reset api-dev api-test seed admin-web customer-web format lint test type-check build clean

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
	@if [ ! -f docker/.env ]; then cp docker/.env.example docker/.env; fi
	docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
	@echo "Waiting for services to be healthy..."
	@sleep 10
	@docker compose -f docker/docker-compose.yml ps

infra-down:
	docker compose -f docker/docker-compose.yml down

infra-reset:
	docker compose -f docker/docker-compose.yml down -v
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
	pnpm --filter @delivary/api exec tsc --noEmit
	cd apps/admin-web && npx vue-tsc --noEmit
	cd apps/customer-web && npx vue-tsc --noEmit

build:
	pnpm -r --filter "./packages/*" build
	pnpm --filter @delivary/admin-web build
	pnpm --filter @delivary/customer-web build

clean:
	find . -name "node_modules" -type d -prune -exec rm -rf {} +
	find . -name "dist" -type d -prune -exec rm -rf {} +
	find . -name ".dart_tool" -type d -prune -exec rm -rf {} +
	find . -name "build" -type d -prune -exec rm -rf {} +

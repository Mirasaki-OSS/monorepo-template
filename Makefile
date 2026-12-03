.PHONY: help docker-services docker-info \
	docker-ps docker-up docker-down docker-build docker-logs docker-deploy \
	docker-ps-% docker-build-% docker-up-% docker-logs-% docker-shell-%

ENV ?= development
PROFILE ?=
# Compose project name (-p); CI/CD sets this so containers are found by project label
COMPOSE_PROJECT_NAME ?=
DEPLOYMENT ?= isolated

VALID_ENVS := production development staging
ifeq ($(filter $(ENV),$(VALID_ENVS)),)
$(error Invalid ENV '$(ENV)'. Use: $(VALID_ENVS))
endif

VALID_DEPLOYMENTS := isolated external
ifeq ($(filter $(DEPLOYMENT),$(VALID_DEPLOYMENTS)),)
$(error Invalid DEPLOYMENT '$(DEPLOYMENT)'. Use: $(VALID_DEPLOYMENTS))
endif

ENV_FILE ?= .env.$(ENV)

# Production and staging can use a private database/network or shared external
# infrastructure. Development always uses the development Compose file.
ifeq ($(ENV),development)
COMPOSE_CONFIG ?= deploy/compose/compose.dev.yaml
else
COMPOSE_CONFIG ?= deploy/compose/compose.prod-$(DEPLOYMENT).yaml
endif

# Runtime env_file paths are resolved relative to the compose file directory.
# Default assumes compose files in deploy/compose and env files in repo root.
RUNTIME_ENV_FILE ?= $(if $(filter /%,$(ENV_FILE)),$(ENV_FILE),../../$(ENV_FILE))
export RUNTIME_ENV_FILE

COMPOSE := docker compose \
	$(if $(COMPOSE_PROJECT_NAME),-p $(COMPOSE_PROJECT_NAME),) \
	-f $(COMPOSE_CONFIG) \
	--env-file $(ENV_FILE) \
	$(if $(PROFILE),--profile $(PROFILE),)

COMPOSE_SERVICES = $(shell $(COMPOSE) config --services)

# Optional extra args for any docker target, e.g. ARGS="--tail=200"
ARGS ?=

# Per-command defaults that can be overridden, e.g. LOGS_ARGS="--tail=200"
PS_ARGS ?= -a
UP_ARGS ?= -d
DOWN_ARGS ?= 
BUILD_ARGS ?= --pull --build-arg ENV=$(ENV)
LOGS_ARGS ?=-f
CLEAN_ARGS ?= --remove-orphans --rmi=all
DEPLOY_ARGS ?= -d --remove-orphans --force-recreate --build --quiet-pull
SHELL_ARGS ?= /bin/sh

define assert-service
$(if $(filter $(1),$(COMPOSE_SERVICES)),,\
$(error Unknown service: $(1). Valid: $(COMPOSE_SERVICES)))
endef

define run-service
$(call assert-service,$*)
$(COMPOSE) $(1) $* $(2) $(ARGS)
endef

# ==============================================
# Docker Compose Usage & Info
# ==============================================
help:
	@echo ""
	@echo "Docker CLI"
	@echo "=========================="
	@echo "Global:"
	@echo "  make docker-up"
	@echo "  make docker-down"
	@echo "  make docker-build"
	@echo "  make docker-logs"
	@echo "  make docker-deploy"
	@echo ""
	@echo "Service:"
	@echo "  make docker-build-web"
	@echo "  make docker-up-api"
	@echo "  make docker-logs-worker"
	@echo "  make docker-shell-web"
	@echo ""
	@echo "Env:"
	@echo "  ENV=staging PROFILE=deploy make docker-up"
	@echo "  DEPLOYMENT=isolated|external (default: isolated; production/staging only)"
	@echo "  DEPLOYMENT=external ENV=production PROFILE=deploy make docker-up"
	@echo "  DEPLOYMENT=isolated ENV=production PROFILE=deploy make docker-up"
	@echo ""
	@echo "Args:"
	@echo "  make docker-logs ARGS=\"--tail=200\""
	@echo "  make docker-logs LOGS_ARGS=\"\" ARGS=\"--tail=200\""
	@echo "  make docker-up-server ARGS=\"--no-deps\""
docker-services:
	@echo "Available services: $(COMPOSE_SERVICES)"
docker-info:
	@echo "ENV=$(ENV)"
	@echo "DEPLOYMENT=$(DEPLOYMENT)"
	@echo "COMPOSE_CONFIG=$(COMPOSE_CONFIG)"
	@echo "ENV_FILE=$(ENV_FILE)"
	@echo "RUNTIME_ENV_FILE=$(RUNTIME_ENV_FILE)"
	@echo "COMPOSE=$(COMPOSE)"

# ==============================================
# Stack-level Commands
# ==============================================
docker-ps:
	$(COMPOSE) ps $(PS_ARGS) $(ARGS)
docker-up:
	$(COMPOSE) up $(UP_ARGS) $(ARGS)
docker-down:
	$(COMPOSE) down $(DOWN_ARGS) $(ARGS)
docker-build:
	$(COMPOSE) build $(BUILD_ARGS) $(ARGS)
docker-logs:
	$(COMPOSE) logs $(LOGS_ARGS) $(ARGS)
docker-clean:
	$(COMPOSE) down $(CLEAN_ARGS) $(ARGS)
docker-deploy:
	$(COMPOSE) up $(DEPLOY_ARGS) $(ARGS)

# ==============================================
# Service-level Commands
# ==============================================
docker-ps-%:
	$(call run-service,ps,$(PS_ARGS))
docker-build-%:
	$(call run-service,build,$(BUILD_ARGS))
docker-up-%:
	$(call run-service,up,$(UP_ARGS))
docker-logs-%:
	$(call run-service,logs,$(LOGS_ARGS))
docker-shell-%:
	$(call run-service,exec,$(SHELL_ARGS))

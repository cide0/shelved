export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)

# Includes the container from `make prod`, so that it is stopped and logged too.
COMPOSE_ALL := docker compose --profile prod

.PHONY: setup up down logs test migration db-reset prod

setup: # First-time setup: creates the settings file .env and builds the containers
	@if [ -e .env ]; then echo ".env already exists and is kept."; \
	else cp .env.example .env && echo "Created .env, now fill in your values."; fi
	docker compose build
	docker compose pull --quiet db

up: # Starts the app and database
	docker compose up --detach --build
	@echo "shelved runs at http://localhost:3000"

down: # Stops them and keeps the data
	$(COMPOSE_ALL) down

logs: # Shows the output of the app and database
	$(COMPOSE_ALL) logs --follow --tail 100

test: # Runs the unit tests for backend and frontend
	docker compose run --rm --no-deps --build backend npm test

migration: # Creates the file for a table change after the tables were edited
	docker compose run --rm --no-deps --build backend npm run migration

db-reset: # Deletes the local database and starts with an empty one
	$(COMPOSE_ALL) down --volumes
	$(MAKE) up

prod: # Builds and runs the same container that Railway gets
	docker compose up --detach --build prod
	@echo "The production container runs at http://localhost:3001"

<p align="center"><img src="./frontend/public/shelved-favicon.svg" alt="icon" width="80"/></p>
<h1 align="center">shelved</h1>
<p align="center"><img src="https://img.shields.io/github/v/tag/cide0/shelved?label=latest%20version&style=flat-square"/></p>

**Please note:** This repo and all of its content have been created 100% by AI (Claude Opus 5.6).

**shelved** is a web app for your books. It is at its very beginning: so far you can open its start page, see whether everything it needs is running and get a first look at its design.

It does not use any outside services yet.

The app has its own PostgreSQL database, which runs next to it in Docker.

## Current Features

### Pages

- **Start page:** Shows whether the app is ready to use and what it is going to look like.
  - "Backend" and "Database" each say "Connected" or "Not connected".
  - The page checks again every few seconds, so you never have to reload it.
  - If the backend can't be reached, the database is shown as "Unknown", because only the backend can ask it.
  - "Colors" and "Elements" show the colors, buttons and input fields of the app, for example an input field with an error. Apart from "Open overlay", the buttons don't do anything yet.
  - "Open overlay" opens a sample window on top of the page. You close it with the X, the Esc key or a click beside it.
  - On phones, the elements come first and the colors are below them.

### Data

- The database is still empty, as there is nothing to save yet.
- Locally, it is kept in a Docker volume on your computer. It stays there when you stop the app, until you run `make db-reset`.

Notes: When the app starts, it waits for the database first. Until then, the start page shows the backend as "Not connected".

## Setup

1. Install the tools and get the key you need:
   - Docker with Docker Compose: https://docs.docker.com/engine/install/
   - `make`, on Ubuntu with `sudo apt install make`
   - A Google Books API key: create a project at https://console.cloud.google.com/projectcreate, enable the Books API at https://console.cloud.google.com/apis/library/books.googleapis.com and create an API key at https://console.cloud.google.com/apis/credentials. Under "API restrictions", allow only the Books API.

2. Copy `.env.example` to `.env` and fill in your values, without spaces, quotation marks or the `$` sign (`make setup` creates the file for you if it doesn't exist yet):
   - `GOOGLE_BOOKS_API_KEY` - Your Google Books API key (not used yet)
   - `ADMIN_USERNAME` - The name of the admin account (not used yet)
   - `ADMIN_PASSWORD` - The first password of the admin account (not used yet)
   - `POSTGRES_USER` - The user of the local database, works as it is
   - `POSTGRES_PASSWORD` - The password of the local database, works as it is
   - `POSTGRES_DB` - The name of the local database, works as it is
   - `DATABASE_URL` - The address the app uses to reach the database, made up of the three values above, works as it is

3. Run these make targets in order:
   - `make setup`
   - `make up`

4. Open your browser and go to http://localhost:3000.

Notes: The ports 3000 and 5432 have to be free on your computer, and 3001 too for `make prod`. With a database program, you can open the local database at `127.0.0.1:5432`. After a change to `.env`, run `make down` and `make up` again.

## Make Targets

There are different make targets available to install and run this project:
- `make setup` - Create the settings file `.env` if there is none yet and build the containers.
- `make up` - Start the app and the database.
- `make down` - Stop them and keep the data.
- `make logs` - Show the output of the app and the database, until you press Ctrl + C.
- `make test` - Run the unit tests for backend and frontend.
- `make migration` - Create the file for a table change after the tables were edited.
- `make db-reset` - Delete the local database and start with an empty one.
- `make prod` - Build the production container and run it at http://localhost:3001, next to the local app and with the same database.

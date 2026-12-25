<p align="center"><img src="./frontend/public/shelved-favicon.svg" alt="icon" width="80"/></p>
<h1 align="center">shelved</h1>
<p align="center"><img src="https://img.shields.io/github/v/tag/cide0/shelved?label=latest%20version&style=flat-square"/></p>

**Please note:** This repo and all of its content have been created 100% by AI (Claude Opus 5.6).

**shelved** is a web app for your books. It is at its very beginning: so far you can create an account, choose a profile picture and look at your own shelf, which is still empty.

It does not use any outside services yet.

The app has its own PostgreSQL database, which runs next to it in Docker.

## Current Features

### Accounts

- **Sign up:** Create an account with only a username and a password. You are logged in right away and don't have to confirm anything.
  - Each username exists only once, no matter how it is capitalized. It has up to 30 characters.
  - The password needs at least 8 characters. There are no other rules for it.
  - "I'm not a robot" keeps bots away. When you tick it, your browser solves a small calculation, which usually takes a few seconds at most. It uses ALTCHA (https://altcha.org), which runs inside the app and not as an outside service.
  - If something is missing or wrong, a short red text below the field tells you what to do.
- **Log in:** You stay logged in until 30 days after your last visit, separately in each browser. Upper and lower case don't matter in your username, only in your password.
  - After 10 wrong passwords for the same username, this username is blocked for 15 minutes, but only for logins from the same internet connection. The page tells you how many minutes are left. Whoever is already logged in stays logged in.
- **Show the password:** The eye in a password field shows what you typed, and another click hides it again.
- **Forgotten password:** Contact an admin, who can send you a reset link. The app itself sends no emails.
  - The page behind the link shows your username. Enter a new password there and click "Save password". This logs you out everywhere, and you log in with the new password.
  - Each link works once and for 24 hours. Your old password keeps working until you have set a new one.
  - Opening the link doesn't use it up. If it was already used, is too old or was replaced by a newer one, the page tells you that it no longer works.
- **Log out:** "Log out" is in the menu of the profile button at the top right. It logs you out in this browser. Your other devices stay logged in.
- **Only with an account:** Without a login, every address leads to the login page. A button there leads to the sign-up page, and another one back.
- **Admin account:** The app creates it when it starts and there is no admin yet, with the name and password from `.env`. Later changes in this file don't change the account. The admin can change the name and the password in the app, but can't delete the account. What only the admin can do is described under "Admin page".

Notes: At most 5 accounts per hour can be created from the same internet connection. The check for robots is valid for 10 minutes, after that you tick the box again. Wrong passwords count for 15 minutes, and a successful login or a restart of the app clears them.

### Settings

"Settings" is in the menu of the profile button at the top right.

- **Profile picture:** "Upload picture" lets you choose a JPEG, PNG or WebP picture. It is saved right away and replaces your old one.
  - The app cuts out the middle of your picture as a small square and shows it as a circle. Photos from phones are turned the right way.
  - All logged-in users can see your picture. Without one, you have a circle with the first letter of your username.
- **Username:** Type a new name and click "Save username". The same rules as for signing up apply. You log in with the new name from then on, and somebody else can take your old one.
  - You can also change only the upper and lower case of your name.
- **Password:** Enter your current password and a new one, and click "Change password". This logs you out everywhere else, only the browser you are using stays logged in.
  - Wrong passwords count for the same limit as at the login, so after 10 of them you have to wait for 15 minutes.
- **Delete account:** The app asks you once more before it deletes your account with your picture and your shelf for good. After that, you are back on the login page. The admin account doesn't have this button.

Notes: A picture can have up to 20 MB and 50 megapixels. Other formats, such as HEIC or GIF, don't work, but iPhones turn their photos into JPEG themselves. You can replace your picture, but not remove it.

### Admin page

"Admin" is in the menu of the profile button, right above "Log out". Only the admin account has it, and the app refuses these actions for everybody else.

- **List of users:** Shows all users with their profile picture and username, sorted from A to Z.
  - The search field at the top finds users by a part of their username. Upper and lower case don't matter.
- **Reset link:** The round button with the key creates a link that lets this user set a new password. It appears below the username, and the button next to it copies it, so you can send it to the user.
  - A new link for the same user replaces the older one, which stops working at once.
  - The link starts with the address you have open at that moment. Create it on the live site if the user should open it there.
- **Delete a user:** The red trash can asks you once more before it deletes the account with its picture and its shelf for good. The user is logged out everywhere.

Notes: You see a link only until you close the overlay. After that, you can create a new one. The admin account itself has no trash can.

### Your shelf

- **Main page:** After the login, you see your own shelf. It is made of oak, has three compartments and no back wall.
  - The logo at the top left always leads back to your shelf and shows all of it again. On phones, the small icon of the app takes its place.
- **Zoom:** Turn the mouse wheel or use two fingers on a trackpad. On phones, you pinch with two fingers. The place under the mouse or between your fingers stays where it is.
  - Only the shelf gets bigger, not the menu bar or the text.
  - The page starts with the whole shelf in the middle, and you can't zoom out any further than that.
- **Move the view:** When you are zoomed in, hold the mouse button and drag, or swipe with one finger. You can't move further than to the edges of the shelf. In a low window, though, you may only see the inside of an empty compartment and no wood.
  - When you change the size of the window or turn your phone, the same part of the shelf stays in the middle.
- **Profile button:** The round button at the top right shows your profile picture, or the first letter of your username. Its menu opens when you move the mouse over it, click it or tap it on phones.
  - After a click or tap, it stays open until you click beside it, click the button again or press the Esc key.
  - "Settings" opens on top of your shelf. The X, the Esc key or a click beside it closes it again.
- **Address:** Each shelf has its own address with a fixed number, for example `/shelf/7`.

Notes: You can't add books yet. You only see your own shelf so far, so every other address leads there too.

### Data

- **Accounts:** The database contains your username and your password. The password is saved as a hash, which nobody can turn back into the password. No email address is saved.
- **Profile pictures:** Only the small square version is saved in the database, 256 pixels wide and high. The file you upload is not kept, and everything hidden in it, such as the place where a photo was taken, is removed. Your browser keeps pictures it has already loaded.
- **Logins:** Your browser keeps a cookie that is only used for your login. The database knows how long it is valid.
- **Reset links:** The database only holds a hash of each link, which nobody can turn back into the link, and how long it is valid. It is deleted when the link is used, replaced or too old.
- **Internet addresses:** The address you sign up from is saved for about an hour, only for the limit of new accounts and without a link to your account. The limit for wrong passwords saves nothing in the database.
- Locally, the database is kept in a Docker volume on your computer. It stays there when you stop the app, until you run `make db-reset`.

Notes: When the app starts, it waits for the database first. Until then, the page says that shelved can't be reached, and opens by itself as soon as it can.

## Setup

1. Install the tools and get the key you need:
   - Docker with Docker Compose: https://docs.docker.com/engine/install/
   - `make`, on Ubuntu with `sudo apt install make`
   - A Google Books API key: create a project at https://console.cloud.google.com/projectcreate, enable the Books API at https://console.cloud.google.com/apis/library/books.googleapis.com and create an API key at https://console.cloud.google.com/apis/credentials. Under "API restrictions", allow only the Books API.

2. Copy `.env.example` to `.env` and fill in your values, without spaces, quotation marks or the `$` sign (`make setup` creates the file for you if it doesn't exist yet):
   - `GOOGLE_BOOKS_API_KEY` - Your Google Books API key (not used yet)
   - `ADMIN_USERNAME` - The name of the admin account, with up to 30 characters
   - `ADMIN_PASSWORD` - The first password of the admin account, with at least 8 characters. If it still has the value from `.env.example`, no admin is created and `make logs` tells you so
   - `POSTGRES_USER` - The user of the local database, works as it is
   - `POSTGRES_PASSWORD` - The password of the local database, works as it is
   - `POSTGRES_DB` - The name of the local database, works as it is
   - `DATABASE_URL` - The address the app uses to reach the database, made up of the three values above, works as it is

3. Run these make targets in order:
   - `make setup`
   - `make up`

4. Open your browser and go to http://localhost:3000.

Notes: The ports 3000 and 5432 have to be free on your computer, and 3001 too for `make prod`. With a database program, you can open the local database at `127.0.0.1:5432`. After a change to `.env`, run `make down` and `make up` again. The local app and `make prod` share their accounts.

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

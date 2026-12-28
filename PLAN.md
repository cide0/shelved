# Shelved: project plan

Dec 24, 2026 · Elias

## What shelved is

Shelved is a web app that shows the books its users own and have already read, made for the user and their friends.

- Users place the books they have on a shelf.
- Users visit their friends’ shelves.
- Users request to borrow books from them.

## Code

| Part | Decision |
| --- | --- |
| Language | TypeScript for frontend and backend |
| Frontend | Vue |
| Backend | Node.js 26 with Express |
| Package manager | npm |
| Database | PostgreSQL, used through Drizzle |
| Unit tests | Vitest for both backend and frontend |
| Linter | None |

- **Vue makes sense here.** Shelves, books and requests are interactive parts that share data, which Vue handles with little code. It builds to plain files that the backend can serve, so one container is enough.
- **PostgreSQL is the right fit.** Users, books, shelves and borrow requests are closely linked, and Railway offers it ready to use.

**Table changes:** the tables are defined in TypeScript with Drizzle. The app applies open table changes itself each time it starts, locally and on Railway, so no extra deploy job is needed. If a change fails, the new version does not start until it is fixed.

**Node.js version:** 26 is the latest version that is ready for use, currently 26.15.1. Version 27 exists only [as an alpha](https://nodejs.org/en/about/releases/) and is planned [for April 2027](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule).

## Environments

There are two environments: local development and production. Everything runs in Docker in both.

|  | Local development | Production |
| --- | --- | --- |
| Runs on | Elias’s laptop, Ubuntu with Docker | Railway, Hobby plan |
| App | Docker container | One Docker container with frontend and backend |
| Database | PostgreSQL in its own Docker container | Railway’s PostgreSQL, which also runs as its own container |
| Started by | Make targets in a Makefile | A push to `main` |

The Hobby plan costs $5 per month and [includes $5 of usage](https://docs.railway.com/pricing/plans.md). Anything above that is billed on top. The app and the database both count. A small app should use an estimated $3 to $5, based on [Railway’s rates](https://railway.com/pricing.md) and mostly for memory.

### Local setup

Code changes show up in the browser as soon as a file is saved, without rebuilding the container. The local container therefore works a little differently from the one on Railway, and `make prod` runs the real one for a check before a push.

The coding happens on the laptop. It only needs Docker and `make`, because Node.js, npm and PostgreSQL run inside the containers. If `make` is missing on Ubuntu, `sudo apt install make` adds it.

| Target | What it does |
| --- | --- |
| `make setup` | First-time setup: creates the local settings file and builds the containers |
| `make up` | Starts the app and database |
| `make down` | Stops them and keeps the data |
| `make logs` | Shows the output of the app and database |
| `make test` | Runs the unit tests for backend and frontend |
| `make migration` | Creates the file for a table change after the tables were edited |
| `make db-reset` | Deletes the local database and starts with an empty one |
| `make prod` | Builds and runs the same container that Railway gets |

### Keys and passwords

The repository will be public, so no key or password is ever part of it, not even in an older commit.

- **Local:** all keys and passwords are in the settings file `.env`. It is listed in `.gitignore`, so Git leaves it out, and in `.dockerignore`, so it does not end up in the container image.
- **Railway:** they are stored in the app’s variables on Railway.
- **In the repository:** `.env.example` lists every setting with a placeholder and no real value. `make setup` creates `.env` from it.
- Only the backend reads keys and passwords. The frontend code never contains them, because every visitor can read it.
- If a key is ever pushed by accident, it is replaced with a new one right away. Deleting it from the code is not enough, because it stays in the history.

## Deploy

Railway watches `main`. Each push builds the app from its Dockerfile and deploys it, and nothing else happens.

- No test jobs or any other jobs run in the pipeline.
- The repository has no GitHub Actions workflows, and Railway’s optional [“Wait for CI”](https://docs.railway.com/deployments/github-autodeploys) setting stays off.
- Unit tests are run locally, so a failing test does not stop a deploy.
- Claude commits to `main` but never pushes. Elias does every push: the first one after step 1, to see if the deploy works, and the next one when all features are finished.

## Features

### Accounts

- Anyone who finds the site can create an account.
- The registration page has a captcha against bots: ALTCHA, which is free and runs inside the app, without an outside service. The visitor’s browser solves a small calculation in the background, and the backend checks the result before it creates the account.
- At most 5 accounts per hour can be created from the same internet connection.
- Users sign up and log in with only a username and password. No email address is stored.
- Passwords have at least 8 characters. There are no other password rules.
- After 10 wrong passwords for the same username from the same internet connection, further attempts from there are blocked for 15 minutes.
- Usernames have up to 30 characters. Upper and lower case make no difference, so “Anna” and “anna” are the same name.
- Logged-in users can change their password after entering the current one.
- Users stay logged in until 30 days after their last visit.
- Users who forget their password get a reset link from the admin and set a new password with it. Each link works only once and for 24 hours. The app itself sends no emails.
- A note on the login page tells users who forgot their password to contact an admin. It names no person or address.
- Each username can exist only once. Users can change theirs at any time.
- The address of a shelf uses a fixed number instead of the username, so links keep working after a name change.
- New users can use the app right after signing up, without confirming anything.
- A profile shows only the username and the profile picture.
- Without a profile picture, a circle with the first letter of the username is shown.
- Nothing on the site is visible without an account, apart from the pages needed to log in, sign up and reset a password.
- There is an admin user for Elias, both locally and on the live site. It is a separate account, not Elias’s normal one, and is also used for debugging. On the admin page, it can delete other users and create password reset links.
- The admin’s username and first password are set as `ADMIN_USERNAME` and `ADMIN_PASSWORD` in the local settings file and in the app’s variables on Railway. The app creates the admin account when it starts and there is no admin yet. The admin can then change the password in the app, and later starts do not reset it.
- Users can delete their own account. This also deletes their picture and their shelf.

### Admin page

- “Admin” is an entry in the profile dropdown that only the admin account sees. It opens as an overlay, like Settings and Friends. The backend also refuses these actions for every other account.
- The overlay lists all users with their profile picture and username, sorted from A to Z.
- A search bar searches the list by username.
- Each user has two buttons: one deletes the user, the other creates a password reset link.
- Before deleting, the app asks, for example, “Delete jonas?”. The account and its shelf are then gone for good.
- A new reset link appears below the user’s name with a copy button, so the admin can send it to the user.
- Creating another reset link for the same user makes the older one stop working. The old password keeps working until the user sets a new one.
- The admin account cannot be deleted. It has no delete button in the list and no “Delete account” in its Settings.

### Profile pictures

- Users can upload their own profile picture.
- The app shrinks each picture to a small size and saves it in PostgreSQL with the user.
- Only one picture is stored per user. A new upload replaces the old one.
- Pictures are not stored in the app container, because Railway starts a fresh container on every deploy and files inside it are lost.

### Books

**Adding a book**

- Users search by title, author or ISBN, or scan the barcode on the book with the phone camera. The app fills in the details and the cover.
- If no book is found, users type in everything themselves. Once the book is on the shelf, they can unbox a cover for it or create their own.
- The app stores title, author, cover, ISBN and page count for each book.
- Users can edit everything about their books and delete them at any time. When a book is taken off the shelf, an “Edit” button is below it, next to “Change cover”. It opens the same form as for adding a book, with “Delete book” at the bottom.

**Read mark**

- Users can store how often they have read a book.
- Not read: nothing is shown, so a book that is only owned has no mark.
- Read once: the read mark is shown.
- Read more than once: the read mark is shown with the number of times.

**Books that are not owned**

- Users can also put books on their shelf that they have read but do not own.
- Such a book is marked as “not owned” when it is opened, and nobody can request to borrow it.

**Rating and comment**

- Users can give a book a star rating and a short comment. The comment is visible to friends.
- A book also shows the star ratings of the user’s friends who rated the same book. Ratings from users who are not friends do not appear at all.
- The average and the number of ratings count only the user’s own rating and those of their friends, so two users can see different numbers for the same book.
- Books with the same title and author count as the same book, so all editions share their ratings. This also works for books without an ISBN.
- Only the stars are shown together. A comment appears only in the book of the user who wrote it.
- The comment is shown on the first page of the book when it is opened.

**On the shelf**

- Books stand on the shelf with their spine to the front. The app draws the spine in a color from the cover, with the title running along it from bottom to top. A book that is laid down with the button lands so that its title reads from left to right.
- Every book has a rounded spine, like a real one, wherever books are shown. On the shelf, the spine has curved ends and is shaded like a rounded surface. When the book turns, the spine really bulges out.
- Small flat cover pictures, for example in search results and in the shop, show a narrow curved edge on the left where the spine is.
- The page count sets how thick the spine is. Very thin and very thick books stop at a smallest and a largest size, so titles stay readable and 50 books always fit side by side.
- Books without a page count are drawn as if they had 200 pages.
- The height of a book fits its original cover. Books without one get a random height, so the heights vary. It is chosen once when the book is added and saved with it, and only changes with the original cover.
- At the start, a shelf holds up to 50 books. Borrowed books count too, as long as they are on the user’s shelf. Users can buy more space in the shop later.
- A shelf can go above its limit only through books the user requested before it was full. See “Lending and borrowing”.
- Hovering over a book highlights it a little and shows the title and author just below the book. For all books on the same board this info appears at the same height, so it does not jump between books of different sizes. The same goes for the first tap on phones.
- Users place their books anywhere they like by dragging and dropping. Books can stand upright on their own, without leaning on anything, but no book ever floats. They can also angle books or lay them on their back, as long as the spine stays visible.
- Clicking a book opens it.

**On phones**

- The first tap highlights a book and shows its title and author. A second tap opens it.
- Touching and holding a book picks it up to move it. A normal swipe moves the view.

**Arranging books**

The [clickable preview](design/arranging-preview/index.html) shows how moving, tilting and laying down books looks and behaves, on computers and phones. Its books are made up. Its file `arrange.js` holds the rules for placing books and can be reused.

- Books never overlap. When a book is dropped into a row, the others slide aside and always keep their order. A dashed outline shows where it will land.
- A standing book that is let go in the air falls straight down onto the board or the books below it. If more than half of it would hang over the edge of those books, it lands next to them.
- A tilted book never floats. It leans against another book or the side of the shelf, otherwise it falls flat. This also happens when the book it leaned on is moved away.
- A lying book never floats either. It falls onto the board or the books below it. If a book is moved out of a pile, the books above it fall down.
- If more than half of a lying book hangs over the book below it, it tips down until its end rests on the board or on another book. A book that lies across two supports stays where it is.
- After moving or holding a book, a round handle tilts it, and a button says “Lay down” or “Stand up”. Books that lie down can be stacked.
- If a new book finds no free spot because the shelf is messy, the app makes room on one board: tilted books stand up straight, and if needed lying books too. Their order stays the same.
- On phones, the shelf zooms in while a book is held, and zooms back out after a tap on an empty spot. At the edge of the screen, the view moves along.

**Covers and books without one**

- Users can unbox a cover with a random pattern in the shop, or create their own on a separate page.
- A missing cover or too few coins never stop a user from adding a book. Without a cover, the book gets a plain cover in a random color from the app’s color scheme, as in the design previews: `#F1EFF6`, `#7A5BD0`, `#CFCADB`, `#5A5568`, `#B69CFF` or `#8F8A9E`. The color is chosen once and saved with the book.
- Users can change the cover of every book on their shelf at any time: to an unboxed cover, to one they created, or back to the original cover if there is one. New covers cost coins, going back to the original cover is free.

### Opening a book

The [clickable preview](design/arranging-preview/index.html) for arranging books also shows how opening a book looks and behaves, on computers and phones. It contains the whole approved book with its animations, pages and functions, in the files `book.js` and `book.css`. The books and texts are made up.

**How it opens**

- The book slides out of the shelf, moves to the middle of the screen and turns to show its cover. The shelf is darkened behind it.
- The book is pulled out in the angle it has on the shelf, also when it is tilted or lies in a pile. It only turns straight on its way to the middle. The [arranging preview](design/arranging-preview/index.html) shows this.
- The other books do not react to this. For example, if the bottom book of a pile is opened, the books above it stay where they are.
- On the way, the book keeps the exact proportions it has on the shelf and only grows as a whole. The title on the spine stays sharp, is never stretched and does not shift.
- The closed book stands slightly turned, so part of the spine stays visible. A line below it says “Drag to turn the book, click to open it”, or “Swipe to turn the book, tap to open it” on phones.
- Users can freely rotate and spin the closed book in every direction, by dragging it with the mouse or a finger. All sides are visible this way: cover, spine, back and the edges of the pages.
- After letting go, the book keeps spinning for a moment and slows down. On a keyboard, the arrow keys turn the closed book.
- A click or tap without dragging opens the book. If it is turned, it first turns back to its cover.
- It stays closed until the user clicks it again. Then it opens like a real book.
- The pages look like cream-colored paper. A computer shows two pages side by side, a phone shows one page at a time.
- Users turn pages by clicking the edge of a page or by swiping. Turning a page is animated and plays a page-turning sound. For now, the sound cannot be turned off.
- Pages bend like paper while they turn. When swiping, the page follows the finger.
- Round arrow buttons also turn pages. They are next to the book on computers and below it on phones. On a keyboard, the arrow keys work too.
- An X at the top right, a click next to the book or the Esc key closes the book. Turning back from the first page returns to the closed cover. A closed book goes back to exactly the same spot and angle on the shelf, so the user’s order never changes.

**First page**

- The first page shows title, author, ISBN, star rating, comment, read mark and, if it applies, the “not owned” mark. It does not show the page count.
- Title and author are at the top, followed by the rating, the comment and the marks. The ISBN is at the bottom.
- The first page shows the stars of the user whose shelf the book is on. Below them are the average and the number of ratings, for example “4.2 from 6 ratings”. A click on it shows each rating with the username.
- On computers, the left side next to the first page shows the inside of the cover, in the color of the book.

**Favorite quotes**

- The quotes section follows the first page. Users can add their favorite quotes to every book on their shelf, including books they do not own. Each quote has the page number it comes from.
- Each quote shows the user who added it.
- Someone who borrows a book can add their own favorite quotes to it before giving it back.
- Everyone who opens a book can read all of its quotes.
- Quotes are typed and shown in the app’s normal font.
- A page holds as many quotes as fit. New pages are added automatically at the end of the quotes section, and the notes section moves back.
- Whoever wrote a quote can change and delete it. The owner of the book can also delete quotes that borrowers left.
- Quotes can be liked with a heart that shows the number of likes. Clicking the number shows who liked the quote, and a second click on the heart takes the like back. Nothing else in a book can be liked.
- Users see the likes on their own quotes but cannot like them themselves.
- The section has the heading “Favorite quotes”. Quotes are sorted by their page number, and an “Add a quote” button follows the last one.

**Notes**

- The notes section follows the quotes section. Users can add their own notes there, each with a page number, to every book on their shelf.
- Notes are visible only to the user who wrote them.
- A page holds as many notes as fit, and new pages are added automatically.
- The section has the heading “My notes” and the line “Only you can see your notes.” Notes are sorted by their page number, and an “Add a note” button follows the last one.

**Writing, editing and deleting**

- Quotes and notes are written in a small window over the book, with the same input fields and buttons as in the rest of the app.
- Each entry has up to 500 characters and needs a page number.
- After saving, the book turns to the page with the new or changed entry.
- The app asks once before it deletes a quote or note.

**In another user’s book**

- Users can only write in books on their own shelf. On another user’s shelf they cannot leave quotes, notes or messages.
- They can like the quotes that are already there.

**Summary and reading excerpt**

- If Google Books has a summary of the book, it is on the back of the book, like on a printed one. The Google logo and a link to the book at Google Books are next to it.
- A summary that is too long for the back gets smaller letters first. If it still does not fit, it ends with “…”, and the link next to it leads to the book at Google Books.
- Without a summary, the back stays empty and has only the color of the book.
- Books with a preview at Google Books have Google’s own “Google Preview” button below the closed book, next to the request button on a friend’s shelf. It opens Google’s viewer with the preview pages inside the app. Books without a preview do not have the button.
- On phones, two fingers zoom the preview pages, as Google’s own zoom buttons are very small. The pages follow the fingers smoothly and then take the nearest of Google’s sizes. The place between the fingers stays where it is, one finger still scrolls, and Google’s buttons keep working.
- The user’s own edition always comes first. If it has no summary or no preview at Google Books, the missing part comes from another edition with the same title and author. The link next to the summary leads to the edition it comes from.

**Building the animation**

- The moving book is a 3D box made with CSS transforms. Its depth is the spine width, enlarged by the same factor as the height. Width and height always use one common scale, because different scales stretch the title.
- `spine.js` and `spine.css` in the arranging preview draw the rounded spine. Seen from above it is a circular arc that bulges out by 24% of the book’s thickness. The spine is cut into 11 narrow strips that are bent along this arc, so any color, pattern and title works on it. Seen straight from the front, it looks the same as the flat spine on the shelf.
- The box starts exactly where the spine is on the shelf, with the same title size and position. The viewpoint moves along with the book, so no side of it appears too early.
- Taking a book out takes about 1.2 seconds, opening the cover 0.9 and turning a page 0.8.
- A turning page is cut into nine strips that follow each other, which makes it bend.
- The page-turning sound is one of four short recordings of a real book page. They are CC0, and `pageSound.ts` names their source.
- If a device is set to reduce motion, the animations are skipped.
- The free rotation is stored as a quaternion, so the book can turn in every direction without getting stuck. A movement of less than 5 pixels with the mouse or 10 with a finger counts as a click.

### Friends and visits

**Becoming friends**

- Every user has a friend code, like on Steam. Users add a friend by entering that person’s code in the Friends overlay.
- Entering a code sends a friend request. The other person accepts or declines it in their notifications.
- When a request is accepted, the user who sent it gets a notification. There is no notification when a request is declined or a friend is removed.
- The Friends overlay shows the picture and username of each friend. A click on a friend opens their shelf, and a small button removes them as a friend.
- Users can get a new friend code with a button in the Friends overlay. The old code then stops working.
- Friends can be removed even while a book is lent between them. The book stays lent until one of the two marks it as given back.

**Visiting a shelf**

- Users can only visit the shelves of their friends.
- A friend’s shelf is the same page as the user’s own shelf. The friend’s picture and, for example, “Anna’s shelf” replace the text “Your shelf”.
- The search bar searches the friend’s books.
- Visitors can open books but cannot move them.
- Owners do not see who visited their shelf.

### Wishlist

- Every user has a wishlist for books they want to have.
- When users add a book with the plus button, they choose whether it goes on their shelf or on their wishlist.
- The wishlist shows the general info of each book. Below it are two links, “Amazon” and “Thalia”, as purple text with a link icon next to them. They open the book at that shop in a new browser tab.
- The app creates both links by itself when a book is added to the wishlist.
- Users can replace the Amazon and the Thalia link of a book with their own links.
- Each book on the user’s own wishlist has a round button that puts it on their shelf and removes it from the wishlist.
- Users can also remove a book from their wishlist without putting it on their shelf.
- Users open their wishlist from the dropdown of the profile button. It opens as an overlay, like Settings, Friends and Notifications.
- Friends can see each other’s wishlists. On a friend’s shelf, a round button next to the name, for example “Anna’s shelf”, opens their wishlist in the same overlay.

**Building the links:** the app builds both links from the ISBN, without a key or an account at the shops. The Amazon link opens the search for exactly this ISBN. The Thalia link opens the book itself. If Thalia does not sell that edition, it shows its homepage instead, and users can set their own link. Own links are only accepted if they are normal web addresses starting with `https://`, because friends can click them too.

| Shop | Link |
| --- | --- |
| Amazon | `https://www.amazon.de/s?k=[ISBN]` |
| Thalia | `https://www.thalia.de/shop/home/suchartikel/EAN[ISBN]` |

For books without an ISBN, both links search the shop for title and author: `https://www.amazon.de/s?k=[title and author]` and `https://www.thalia.de/suche?sq=[title and author]`.

### Lending and borrowing

**Requesting a book**

- Users can request to borrow a book when visiting a friend’s shelf. Only friends can request books.
- The request button is in two places: next to the title and author that appear when hovering over a book, and below the book in the big view.
- A request is a single click, without a message.
- A book can only be requested from its owner’s shelf, not from the shelf of someone who has borrowed it.
- While a book is lent out, nobody can request it until it has been returned.
- When a user’s own shelf is full, they cannot request books.
- Requests sent before the shelf was full stay valid. If the owner accepts, the book is still placed on the borrower’s shelf, even if that goes above the limit.
- Users can take back a request with the same button, as long as the owner has not answered it.

**Answering a request**

- The request appears in the owner’s notifications. There the owner chooses whether to lend the book or not.
- The book counts as lent as soon as the owner accepts. The borrower then gets a notification that they have received the book.
- If the owner declines, the user who asked gets a notification. If several users asked for the same book and one gets it, the others are notified too.
- There is no return date.

**While a book is lent**

- On the owner’s shelf, the book stays in its place but looks faded. Hovering over it and opening it both show who has it.
- On the borrower’s shelf, the book appears by itself. A border around it shows that it is borrowed and not owned, and it is marked as borrowed when opened.
- Borrowers can move a borrowed book around their shelf like their own books.
- On the borrower’s shelf, the book shows the borrower’s own rating, comment and read mark, which they can fill in. The owner’s stay unchanged on the owner’s shelf.
- The owner cannot delete a book while it is lent out, only after it has been given back.

**Giving a book back**

- Either the owner or the borrower can mark the book as given back.
- The owner gets a notification that the book is back on their shelf.
- After the return, the app asks the borrower whether to keep the book on their shelf as “read, but not owned”. Otherwise it disappears from their shelf.
- Quotes the borrower wrote stay in the owner’s book. If the borrower keeps the book on their shelf, their own copy shows these quotes too.
- The borrower’s private notes stay saved. They show up again if the borrower keeps the book on their shelf or borrows it again.

**Deleted accounts**

- Accounts can be deleted by the user or removed by the admin even while books are lent.
- If the borrower’s account is deleted, the book goes back to its owner’s shelf. If the owner’s account is deleted, the book disappears from the borrower’s shelf. The other person gets a notification.
- Quotes the deleted user left in friends’ books stay there without a username. The likes they gave disappear.

### Coins

Users earn coins in the app and spend them in the shop. New users start with 1,000 coins.

| Action | Coins |
| --- | --- |
| Adding a book to the own shelf | 500 |
| Reading a book for the first time | 1,000 |
| Rating a book | 300 |
| Adding a quote | 200 per quote |
| Lending a book, paid when it is given back | 500 |
| Daily wheel of fortune | up to 7,500 |

- Writing a comment and becoming friends do not give coins.
- The same book pays only once for being added, read and rated. The app remembers what has already paid, so deleting a book and adding it again gives no coins.
- A book that was already read when it is added only pays for being added. Reading it again later gives no coins either.
- Quotes have no limit: every added quote pays.
- Lending the same book again pays again, but only once per book and friend.
- Borrowers earn coins with a borrowed book for reading it, rating it and adding quotes, but not for getting it on their shelf.

### Shop

One button in the menu bar shows the coin and the user’s balance. A click on it opens the shop as an overlay.

| Item | Coins |
| --- | --- |
| Book cover with a random pattern | 1,000 |
| One spin on the wheel of fortune | 3,000 |
| More shelf space | 2,000 |
| Dark wooden shelf | 2,000 |
| Plastic shelf in any color the user picks | 3,000 |
| Plant pot | 2,000 |
| Cactus | 2,000 |
| Dog bed with a wiener dog | 10,000 |

- **Covers:** one design covers the front, the spine and the back of a book. The user unboxes it at random out of at least 5,000 patterns. The shop shows how many the user has unboxed so far.
- **Shelf space:** a new section is added at the right end of the shelf, which makes it longer. It is half as long as the first shelf and has room for 25 more books, so the indicator then shows, for example, “48 / 75”. Users can buy as many sections as they like, each for 2,000 coins.
- **Shelf types:** a bought shelf replaces the look of the user’s whole shelf. Users can switch between all shelves they own at any time for free, and change the color of the plastic shelf for free.
- **For visitors:** friends who visit the shelf see its type, its color, all sections and all decorations.
- **Decorations:** users can buy as many plant pots and cacti as they like and place them on the shelf. They only stand upright, can be put away and placed again later, and do not count toward the number of books. They can only be placed where there is enough space for them. More decorations can follow later.
- **Dog:** the dog bed stands on the floor in front of the shelf, not on a board. The wiener dog sleeps in it or walks around in front of the shelf, and it can be petted. Bed and dog do not hide too much of the books.
- If decorations leave no room for a new book although the shelf is not full yet, the app says: “Put away a decoration to make room.”

**Unboxing covers**

- Unboxing works like the Mystery Vinyl in [music-hub](https://github.com/cide0/music-hub): a box drops in and hops until the user clicks it. The lid comes off, and the user drags the book with its new cover out of the box. The code is in `public/js/unbox.js` there.
- The same pattern is never unboxed twice by the same user.
- An unboxed cover is on one book at a time, but the user can move it to another book.
- The title and the author are on a small plain label on the front, and the title is on one on the spine, so they stay readable on every pattern.
- When a book is taken off the shelf, a “Change cover” button is below it. It opens the user’s unboxed covers and the original cover, with a button for unboxing a new one.

**Building the cover patterns**

The [cover preview](design/cover-patterns/index.html) shows the patterns on a book, flat and on the shelf. Its code is in `design/cover-patterns`.

- `patterns.js` draws all patterns with code, without any image files. There are 6,048: 28 styles in 36 colorways, each in 6 variants with a different size or arrangement.
- Front, spine and back are three parts of the same drawing, so the pattern runs on around the edges of the spine at any book thickness.
- The app only saves the id of a pattern, for example `mushrooms-forest-3`. The same id always gives the same cover. New styles and colorways can be added later, but existing ones must not change.
- `unbox()` picks a random pattern. The backend calls it and takes the coins in the same step, so nobody can choose a pattern or change their coins in the browser.
- `app.js`, `style.css` and `index.html` are only for the preview.
- The spine is rounded, and the pattern runs on across it. `spine.js` and `spine.css` build it and are the same files as in `design/arranging-preview`.

### Own covers

Users design a cover for a book themselves, on a separate page. Making one costs 2,500 coins.

- The front, the spine and the back are designed separately.
- Each of the three gets a base color and up to 5 decorative items.
- The items are the parts and shapes of the random patterns. All of them are unlocked from the start, users only pay for making the cover.
- The label with the title and author on the front can be moved and resized.
- Users choose one font for all text on the cover, out of 14. It also applies to the summary on the back, if the book has one. Mystery and original covers keep their look.
- The button that creates the cover plays an animation: the three parts are made first, then the full book. It should feel like the book is really being made.
- A finished cover works like a mystery cover: it stays in the user’s collection, is on one book at a time, and can be moved to another book for free. The title, author and summary on it then change to those of the new book.
- A finished cover cannot be changed. A new design is a new cover for 2,500 coins.
- “Change cover” on a book taken off the shelf also shows the user’s own covers, and has a button “Create a cover” next to “Unbox a new cover”.

**The page “Create a cover”**

The page and the animation are approved and work as in the [cover maker preview](design/cover-maker/index.html).

- There are 40 shapes. Users drag them on the cover, resize and turn them, change their one or two colors, bring them to the front or remove them.
- There are 24 ready colors, plus a color field for any other color. An undo button takes back the last change.
- The label on the front always stays completely on the cover. The title on the spine and the summary on the back are placed automatically. A summary that is too long gets smaller letters, then ends with “…”.
- The button “Make this cover” shows the price. It is gray when the user does not have enough coins.
- The animation takes about 8 seconds, has sounds and can be skipped. The three parts are cut, rolled with color, stamped with the design and joined, then the pages are glued in, the spine bends round and the cover closes. The finished book spins and can be turned by dragging. It plays on the app’s normal background color.

**Building the own covers**

The code is in `design/cover-maker`.

- `parts.js` has the shapes, colors and fonts, and draws the front, spine and back.
- The app saves a cover as a small JSON object, not as a picture: the base colors, the shapes with their place, size, angle and colors, the font, and the place and size of the label. Title, author and summary are not part of it. Existing shapes and fonts must not change later, new ones can be added.
- The backend checks a new cover, for example that no part has more than 5 shapes, and takes the coins in the same step as saving it.
- `making.js` is the animation and `making-sound.js` has its sounds. The animation uses three.js, a 3D library of about 0.7 MB. In the app it comes from npm and only loads when a cover is made.
- The rounded spine has the same arc and shading as `spine.js` and `spine.css` in `design/arranging-preview`. On the page it is a flat picture with curved ends, in the animation `making.js` really bends it.
- The fonts are Figtree, Playfair Display, EB Garamond, Abril Fatface, Cinzel, Josefin Sans, Bebas Neue, Righteous, Fredoka, Special Elite, Caveat, Pacifico, Bangers and Grenze Gotisch. All are free and include ä, ö, ü and ß. They are on npm as `@fontsource/…`.
- `index.html`, `style.css` and `maker.js` are the preview of the page.

### Wheel of Fortune

The daily wheel comes from [music-hub](https://github.com/cide0/music-hub), with the same design, animations and sounds. The [working wheel](design/wheel-of-fortune/index.html) can be tried out, and its code is in `design/wheel-of-fortune`.

- The wheel icon in the menu bar opens the wheel as an overlay. The icon glows while a spin is waiting.
- Every user has one free spin a day. It comes back at midnight in the user’s time zone, and until then the overlay shows a countdown.
- A click on the wheel spins it. The number in its middle shows how many spins are left.
- Won respins are kept until they are used.
- Won coins fly from the wheel up to the coin balance.
- The overlay cannot be closed while the wheel is turning.
- The prizes made for music-hub are left out: Pressing Item, Mystery Vinyl and Exclusive, together with their prize list and showcase. The coin is thick gold with a ribbed edge and has a bookmark on it instead of a music note.
- The wheel has eight fields. 500 coins and Nothing appear twice, so every big prize sits between two small fields, and the jackpot of 7,500 coins has the shining gold field.

Without those three prizes, the remaining ones keep their chances relative to each other, so each comes up about one and a half times as often. The average win rises from 888 to 1,325 coins per spin.

| Prize | Chance in music-hub (%) | Chance in shelved (%) |
| --- | --- | --- |
| 500 coins | 27.5 | 41.0 |
| Nothing | 18.5 | 27.6 |
| 2,500 coins | 8 | 11.9 |
| 5,000 coins | 5 | 7.5 |
| 7,500 coins | 4 | 6.0 |
| 3 respins | 4 | 6.0 |

The coin balance is shown in the menu bar, on the button that opens the shop.

**Building the wheel**

- `wheel.js`, `coins.js`, `sound.js`, `prizes.js`, `wheel.css` and `wheel-colors.css` are the wheel itself, along with the overlay, the coin and the menu button in `index.html`. `preview.js`, `preview.css` and `store.js` are only for trying it out.
- Suggestion: the backend draws the prize, saves it at once and checks that a spin is left, so nobody can change their coins in the browser. `store.js` describes the two calls the wheel needs for this.
- If a device is set to reduce motion, the animations are skipped.

### Book data and covers

This is how the app gets the data, the cover and the spine color of a book.

1. **Read the barcode.** The barcode on a book contains its ISBN. The [barcode-detector](https://www.npmjs.com/package/barcode-detector) package reads it in the browser from the camera picture. The camera needs a secure address, which Railway provides.
2. **Find the book.** The backend always searches [Google Books](https://developers.google.com/books/docs/v1/using), which knows English books much better, and the [German National Library](https://www.dnb.de/EN/sru), which knows German editions and their page counts much better, at the same time. The library is free, needs no key and [allows its data to be stored](https://www.dnb.de/businessmodel). The results are in one list with two parts, first Google’s, then the library’s, because [Google’s rules](https://developers.google.com/books/branding) forbid reordering its results or mixing them with others. If one of the two can’t be reached or Google’s daily limit is used up, the other one’s results are shown. The user picks the right edition from the results.
3. **Find the cover.** The backend looks up the ISBN at [Open Library](https://openlibrary.org/dev/docs/api/covers) first, then at Google Books. The app stores the address of the cover image, not the image itself, because [Google’s terms](https://developers.google.com/terms) forbid permanent copies.
4. **Get the spine color.** When a book is added, the backend loads the cover once into memory, shrinks it and picks out its main colors with [node-vibrant](https://www.npmjs.com/package/node-vibrant). The strongest color becomes the spine color. If the cover has only white, gray or black, the most common of these is used. The image is then discarded.
5. **Keep the title readable.** The backend picks white or dark text for the spine, whichever stands out more. The spine color and text color are stored with the book, so the shelf loads without reading any cover again.
6. **Find the summary and the excerpt.** When a user takes a book off the shelf, the backend looks up its ISBN at Google Books, even if the other details came from the German National Library. The `description` field holds the summary, and `viewability` and `embeddable` tell whether there is a preview that the app may show. If one of them is missing, the backend looks for another edition with exactly the same title and author. The summary is not saved in the database, because [Google’s terms](https://developers.google.com/terms) forbid permanent copies. It contains simple HTML such as bold text and line breaks, so the backend removes everything else before it is shown.
7. **Show the excerpt.** The [Google Books viewer](https://developers.google.com/books/docs/viewer/developers_guide) is loaded only after a click on “Google Preview”, so nothing is loaded from Google’s viewer before that. The viewer cannot be zoomed with two fingers and only knows fixed sizes. So the app enlarges the pages as a picture during the gesture and then calls the viewer’s `zoomIn` and `zoomOut`. Enlarging the whole viewer instead would push its toolbar off the screen, and only using its steps would be jerky.

Google Books has two conditions: a free key from a Google account, stored in Railway and in the local settings file, and [the Google logo and a link](https://developers.google.com/books/branding) next to everything that comes from it.

In a test on December 24, 2026 with 75 German editions from 2003 to 2022, the German National Library had the page count for 69, and Open Library had a cover for 35. Google Books could not be tested without a key.

In a test on December 26, 2026 with 59 editions of 30 German books, Google Books had a summary for 26 of the exact editions, but a preview for only 1. With other editions of the same title and author, 28 of 29 books had a summary and 22 a preview, so Elias decided to use those too.

Books without a page count are drawn as if they had 200 pages.

## Design

The interface follows the design of Spotify: a similar font, rounded borders, the same structure of elements and the same general UX feel.

- Shelved is a single-page app.
- The login page shows the logo with the username, the password, the buttons “Log in” and “Sign up” and the note about forgotten passwords below it, all in one centered column. The sign-up page has the same style, and so do both pages on desktop.
- On the sign-up page, the captcha is a row with a checkbox and “I’m not a robot”, and “At least 8 characters” is shown below the password field.
- The page behind a password reset link has the same style. It shows the username of the account, one field for the new password and the button “Save password”. After saving, it says that the password is changed and offers “Log in”.
- If a reset link was already used or is older than 24 hours, the page says: “This link no longer works. Contact an admin to get a new one.”
- If something is missing or wrong in a form, a short red message appears below that field.
- Every password field has an eye icon that shows or hides the typed characters.
- For logged-in users, the main page is the shelf itself. It contains only their own shelf, the menu buttons and one row above the shelf, with the text “Your shelf” on the left and a search bar on the right.
- On mobile, the text “Your shelf” is centered, and the search bar is centered below it.
- The text “Your shelf” is smaller than the text in the app’s logo: 28 px on computers and 24 px on phones. Titles of friends’ shelves, like “Anna’s shelf”, have the same size.
- Next to the text “Your shelf”, an indicator shows how many books the user has out of how many fit on the shelf, for example “48 / 50”.
- The indicator also counts borrowed books while they are on the user’s shelf. It can go above the limit, for example “51 / 50”, when books arrive that were requested before the shelf was full.
- When the shelf is full, trying to add another book shows “Your shelf is full.” in red below the button. The wishlist shows the same text when the user tries to put a book on the full shelf.
- While the user’s shelf is full, the “Request to borrow” button on friends’ shelves is gray and cannot be clicked. Below it is the text “Your shelf is full.” in red.
- When users search for a book title or an author, the matching books on the shelf are highlighted.
- During a search, all other books get darker. If a match is outside the visible part of the shelf, the view moves to it. If nothing matches, a small note says “No matching books”.
- Clicking the logo at the top left opens the user’s own shelf again.
- On phones, the menu bar shows the favicon instead of the logo, because the logo is too big there. A click on it also opens the user’s own shelf.
- The profile button is at the top right, in the same row as the logo, on computers and phones. It shows the user’s profile picture, or the first letter of the username if there is none.
- A round plus button for adding books is in the same row, to the left of the profile button.
- The menu bar also has a round button with the wheel icon from music-hub, on computers and phones. It is to the left of the plus button and opens the daily wheel of fortune as an overlay. While a free spin is waiting, the button glows purple and the wheel in it turns a little now and then.
- The menu bar also has a button that shows the coin and the user’s balance, on computers and phones. It opens the shop as an overlay.
- The shop overlay and everything that can be bought look and work as in the design preview, on the page “Shop”. The random cover is a wide card on top, with “12 of 6,048 unboxed” below its name. The other items are cards with a picture, and the price is the button for buying. It is gray when the user does not have enough coins.
- There is no extra question before buying. A cover costs its coins only when the box is opened. A bought wheel spin opens the wheel right away.
- Users switch between the shelves they own in the shop. For the plastic shelf, a small panel with a free color field and 8 ready colors opens, and the shelf shows the color right away.
- A new shelf section shares an upright post with the part next to it.
- A new plant pot or cactus first stands in the widest gap on the shelf, and the user drags it from there. A click on it shows “Put away”. The shop then has a “Place it” button that brings it back for free.
- The dog bed stands in front of the shelf, and the shelf moves up a little to make room for it. Users can drag the bed left and right, and a click on it shows “Put away”. The dog is a long-haired wiener dog with red-brown fur. It sleeps until it is clicked, is petted in its bed first, then jumps out, walks around and goes back to its bed. It turns like a real dog: the head goes first, then the body bends around while the paws step. When it is clicked, it wags its tail and hearts come up. Each shelf can have one dog, and friends who visit can pet it too.
- The pictures of the dog, its bed, the plant pot and the cactus are in `design/shelf-decorations`. `dogin.js` there is the dog’s behavior in the design preview, and `dog.json` has the sizes and the order of the pictures.
- “Wishlist” is the first entry in the profile dropdown, with a gift icon. The round button that opens a friend’s wishlist from their shelf has the same icon.
- The wishlist overlay shows the cover, title, author and page count of each book. Below them are the links “Amazon” and “Thalia” in the app’s purple, each with a small link icon.
- On the user’s own wishlist, each book also has two round buttons: a pencil that opens “Edit links”, and a shelf icon that puts the book on the shelf. Friends do not see these two buttons.
- “Edit links” has one field for the Amazon link and one for the Thalia link. Clearing a field brings the automatic link back. Below them, the button “Remove from wishlist” takes the book off the wishlist after asking first. It is not in the pictures, as Elias decided on it later.
- “Add this book” has a switch between “Shelf” and “Wishlist”. For the wishlist, the fields for owning, times read, rating and comment are hidden and the button says “Add to wishlist”. Afterwards the wishlist opens.
- Hovering over the profile button shows a dropdown with Wishlist, Settings, Friends and Notifications. Each of them opens as an overlay with its content, not as a new page. The admin account also has the entry “Admin”. The friends list is therefore not on the main page.
- On phones, a tap on the profile button opens the dropdown. “Log out” is at the bottom of it.
- New notifications are shown as a small yellow number at the top right corner of the profile button. The same number is next to “Notifications” in the dropdown and in the title of the overlay.
- The number disappears once the user has opened the notifications. In the list, each new notification has a yellow “New” label, so users see which ones are new. The labels go away when the notifications are closed.
- Overlays close with the X button, the Esc key or a click beside them.
- The Settings overlay contains the profile picture, the username, the password and deleting the account.
- The Friends overlay has a field for entering a friend code at the top, with a round button that sends the request. Below it is the user’s own code, with round buttons to copy it or get a new one. Then comes the friends list.
- Each friend in the list has a small X. A click on it first asks, for example, “Remove jonas?”, with the buttons “Remove” and “Cancel”.
- In the admin account’s dropdown, “Admin” is right above “Log out” and has a shield icon.
- The Admin overlay has the search field for usernames at the top and the list of users below it. Each user has two round buttons: a key that creates a reset link and a red trash can that deletes the user. The admin’s own row has only the key. If nothing matches the search, a note says “No matching users.”
- Clicking the trash can replaces the row with the question, for example, “Delete jonas?”, the text “Account and shelf will be gone for good.” and the buttons “Delete” and “Cancel”.
- A new reset link appears in a field below the user’s name, with a round copy button next to it. The text below says “Works once and for 24 hours.” If it replaces an older link, the text is “This is a new link. The older one no longer works.” After copying, it says “Link copied.”
- The plus button opens the “Add a book” overlay. It has a search field with a search button at its end, and each result shows the cover, title, author, year and page count. On phones, a round button next to the search field opens the barcode scanner.
- A click on a result shows the book’s details, with an “Edit” button to change them. Below are a checkbox “I own this book”, which is on by default, the number of times read, the star rating, the comment and the button “Add to shelf”.
- “Type it in” opens the same form with empty fields.
- After adding a book, the overlay closes. The new book stands in a free spot on the shelf and is highlighted.
- The border around a borrowed book is purple with a thin dark line, so it also stands out on purple books.
- The buttons for borrowing say “Request to borrow”, “Take back request”, “Lend it” and “Decline”. The preview shows the notification texts.
- The button for marking a book as given back is below the book in the big view, in the same place as the request button.
- After giving back a borrowed book, the user is asked right below the book: “Keep it on your shelf as ‘read, but not owned’?”, with the buttons “Keep it” and “Remove it”.
- Buttons that open other overlays or pages are rounded or circular, with an icon inside.
- UI elements of the same type, such as input fields, look identical across the whole app.
- All styles, UI elements and everything else also work on mobile and look really good there. They are tested in mobile view.
- The default shelf has a light brown, oak-like wooden style that looks realistic. It has no back wall.

  The wood pictures are `design/oak.jpg` for the boards and `design/oak-upright.jpg` for the posts.
- The shelf always looks the same, also on phones. On phones, the view starts with the whole shelf visible and centered, not zoomed in. If the user has bought more sections, it starts with the first part of the shelf at the same size, and swiping shows the rest on the right. Users can zoom and pan.
- The colorway is clean and modern: a dark interface with purple tones. All colors are variables in a separate CSS file.

**Font:** Figtree, which is [free to use](https://raw.githubusercontent.com/google/fonts/main/ofl/figtree/OFL.txt). Spotify’s own font is [exclusive to Spotify](https://newsroom.spotify.com/2024-05-22/introducing-spotify-mix-our-new-and-exclusive-font/).

**Colors:** the [design preview](https://claude.ai/artifact/WcFNpgHwqa4VyuLmRs7i7x) shows them in use, along with every approved screen. Its books and names are made up.

| Used for | Variable | Value |
| --- | --- | --- |
| Background | `--color-background` | #0E0F11 |
| Panels | `--color-surface` | #17181B |
| Buttons, input fields | `--color-surface-raised` | #24262A |
| Hover, active | `--color-surface-hover` | #32353B |
| Input borders | `--color-border` | #7C818A |
| Text | `--color-text` | #FFFFFF |
| Quiet text | `--color-text-muted` | #B4B8BF |
| Accent (purple) | `--color-accent` | #B69CFF |
| Text on accent | `--color-on-accent` | #1E0F45 |
| Errors, deleting | `--color-danger` | #FF8F85 |
| Number of new notifications (yellow) | `--color-badge` | #FFD54A |
| Oak, light | `--color-oak-light` | #EBD3AB |
| Oak | `--color-oak` | #D9B682 |
| Oak, dark | `--color-oak-dark` | #BD945A |
| Paper of an open book | `--color-paper` | #F7F0DF |
| Paper edges | `--color-paper-edge` | #E3D7BC |
| Lines on paper | `--color-paper-line` | #DDD0B4 |
| Text on paper | `--color-ink` | #2A2530 |
| Quiet text on paper | `--color-ink-muted` | #665E6B |
| Accent on paper (dark purple) | `--color-ink-accent` | #5F3FBA |

### Design files

The `design` folder comes with this plan. Its previews show how the approved parts look and behave, and their code can be reused. All books and names in them are made up.

| Path | What it is |
| --- | --- |
| `design/screens` | Pictures of every approved screen, on computers and phones |
| `design/arranging-preview` | Working preview of the shelf: arranging, opening and reading books |
| `design/cover-patterns` | The random covers and their preview |
| `design/cover-maker` | Working preview of the page “Create a cover” with its animation |
| `design/wheel-of-fortune` | The working wheel |
| `design/shelf-decorations` | Pictures of the dog, its bed, the plant pot and the cactus, and the dog’s behavior |
| `design/logo` | The logo and the favicon |
| `design/oak.jpg`, `design/oak-upright.jpg` | The wood of the default shelf |

To try the previews, run `python3 -m http.server` in the `design` folder and open `http://localhost:8000` in the browser. `dogin.js` does not run on its own. It has placeholders such as `DOGINFO`, which stands for the content of `dog.json`.

### Logo

The logo is the word “shelved” in Figtree, with books in place of the l and the v. It sits at the top left of the page. On phones, the menu bar shows the favicon there instead.

![The word shelved in white letters, with a thin purple book as the l and two leaning purple books as the v](design/logo/shelved-logo.svg)

- **l:** a thin upright book.
- **v:** two books, one leaning against the l and one against the e.
- **Colors:** white letters (#FFFFFF), purple books (#B69CFF) and one darker purple line on each book (#7A5BD0).
- **File:** `design/logo/shelved-logo.svg`, which has a transparent background and does not need the font to be loaded.

### Favicon

The favicon is a circle with the three books from the logo on a dark gray background.

![Three purple books on a dark gray circle, one upright and two leaning in a v shape](design/logo/shelved-favicon.svg)

- **Colors:** dark gray background (#32353B), like the buttons in the menu bar, books and lines in the same purples as in the logo.
- **File:** `design/logo/shelved-favicon.svg`, which is transparent outside the circle.

## AGENTS.md

The repository gets an `AGENTS.md` with these rules:

```markdown
# Working on shelved

- After every new implementation, test the feature locally with the browser extension before committing. Always test it in mobile view too: everything must work and look really good there.
- Commit every change directly to main, but never push. Elias does every push.
- Keep the README up to date.
```

## README

The README is built the same way as the one of [music-hub](https://github.com/cide0/music-hub). Only its structure and style are used, not its content.

### Structure

1. **Header, centered:** the favicon at 80 pixels wide, the app name as the title, and a small flat badge with the latest version from shields.io. The badge shows the newest version tag, such as v1.0.0, so it works once the repository is public and has its first tag.
2. **AI note:** one line starting with a bold “Please note:”, which says that the repo and all of its content were created 100% by AI and names the Claude model.
3. **Introduction:** two or three short paragraphs. The first starts with the app name in bold and says what the app is and what users can do with it. The next ones name the outside services it uses and where the data is stored.
4. **Current Features:** split into subsections. The first is “Pages”, followed by one for each larger topic that belongs to no single page, and a last one about data.
5. **Setup:** numbered steps from the needed accounts and keys to opening the app in the browser. One step lists every setting from `.env.example` with a short explanation. Another lists the make targets to run, in order.
6. **Make Targets:** one introducing sentence, then a list of all targets with one short sentence each.

### Style

- The text speaks directly to the reader as “you” and is written for users, not only for developers.
- Each feature is a bullet that starts with its name in bold and a colon, followed by what it does. Details are indented bullets below it.
- Details describe what users see and can do, including special cases and what is different on phones.
- Names of buttons and labels are bold or in quotation marks. Commands, file names and settings are in code style.
- Limits and exceptions follow at the end of a section as a line that starts with “Notes:”.
- Links to outside services are written out, so they can be copied.
- There are no screenshots, no table of contents and no sections about tests, contributing or the license.

### Template

```markdown
<p align="center"><img src="[path to the favicon]" alt="icon" width="80"/></p>
<h1 align="center">shelved</h1>
<p align="center"><img src="https://img.shields.io/github/v/tag/[owner]/[repo]?label=latest%20version&style=flat-square"/></p>

**Please note:** This repo and all of its content have been created 100% by AI ([Claude model]).

**shelved** is [what the app is]. [What users can do with it.]

[Outside services the app uses.]

[Where the data is stored.]

## Current Features

### Pages

- **[Page]:** [What it does.]
  - [Detail]

### [Larger topic]

- [Feature]

### Data

- [What is stored and where.]

Notes: [Limits and exceptions.]

## Setup

1. [Accounts and keys that are needed, with links]
2. Copy `.env.example` to `.env` and fill in your values (`make setup` creates the file for you):
   - `[SETTING]` - [What it is]
3. Run these make targets in order:
   - `make setup`
   - `make up`
4. Open your browser and go to [local address].

## Make Targets

There are different make targets available to install and run this project:
- `make [target]` - [What it does.]
```

The README only describes features that already exist. When a change adds or changes something users can see, a setting or a make target, the README is updated in the same change. Small visual polish and bug fixes need no entry.

## Step by step list

### How the steps are carried out

One main session of Claude Code leads the work. Only it has the whole plan, and it does not build anything itself. The steps are done one after another, because each one builds on the earlier ones.

1. **Ask.** If a step has an “Ask Elias” line, the main session asks first and waits for the answer. The same goes for any question that comes up during a step. Nothing is guessed or added.
2. **Build.** A new sub agent does the step. It gets only the text of the step, the parts of the plan listed under “Gets”, and what it needs to know from earlier steps. It is told not to open the plan. It writes the code and the unit tests, runs `make test`, updates the README and reports what it built. It does not commit.
3. **Test.** Another new agent tests the step in the running local app with the browser extension, on a computer-sized page and in mobile view at 390 × 844 pixels. It gets the text of the step, the “Test” line and the same parts of the plan. It compares the result with the pictures and previews, checks the browser console for errors and changes no code.
4. **Fix.** If something is wrong, a new sub agent gets the findings and fixes them. Then a new agent tests again. If the problem is still there after three rounds, the main session asks Elias.
5. **Commit.** When the test is successful, the main session ticks off the step in this plan and commits everything to `main`, with one commit per step. It never pushes. Elias does every push.

If the main session ends early, a new one continues with the first step that is not ticked off.

**Every sub agent also gets** the section Code, the color table, and the general points from Design: the look of shared elements, overlays, rounded buttons and mobile view.

**Later features:** buttons and links for something that comes in a later step are left out until that step.

**Test accounts:** the browser extension [stops at login pages and captchas](https://code.claude.com/docs/en/chrome) and leaves them to the user. So in step 4, Elias creates two test accounts and logs in to them and to the admin account, each at its own address. They count as separate sites, so all three stay logged in at the same time.

| Address | Account |
| --- | --- |
| `localhost` | First test user |
| `127.0.0.1` | Second test user, a friend of the first |
| `admin.localhost` | The admin |

The local database is not emptied without asking Elias, because the test accounts would be gone. If a test needs coins or a new wheel spin, the main session sets them in the local database.

**Mobile view:** a normal browser window does not get as narrow as a phone. The test agent then shows the app in a frame of 390 × 844 pixels on the page.

### Step 1: Local environment and start page

- [x] Copy this plan and the `design` folder into the existing repository (Elias)
- [x] Install the [Claude in Chrome extension](https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn), sign in there with the same account as in Claude Code, and start the main session in the project folder with `claude --chrome` (Elias)
- [x] Add `AGENTS.md`
- [x] Add `.gitignore`, `.dockerignore` and `.env.example` before any code, so that no key or password reaches the repository
- [x] Create the Vue frontend and the Express backend in TypeScript, with one start page that shows the backend and database are connected
- [x] Set up Drizzle, so that the app waits for the database and applies table changes when it starts
- [x] Set up Vitest for backend and frontend
- [x] Write the Dockerfile that puts frontend and backend into one container
- [x] Set up the app and PostgreSQL in Docker for local development, with code changes showing up on save
- [x] Add the Makefile with the targets listed above
- [x] Write the README with the structure and style described above
- [x] Create the free Google Books key (Elias)
  1. Sign in to the [Google Cloud console](https://console.cloud.google.com/projectcreate) and create a project, for example “shelved”.
  2. Open the [Books API page](https://console.cloud.google.com/apis/library/books.googleapis.com) with that project selected and click **Enable**.
  3. Go to [Credentials](https://console.cloud.google.com/apis/credentials), click **Create credentials**, then **API key**.
  4. Under **API restrictions**, allow only the Books API. Then create and copy the key.
  5. Keep the key for the next item, where it is saved as `GOOGLE_BOOKS_API_KEY`. It never goes into the repository.
- [x] Create and fill in the local settings file `.env` (Elias)
  1. Open a terminal in the project folder and run `make setup`. It creates `.env` from `.env.example`.
  2. Open `.env` in a text editor. The file is hidden, so press **Ctrl + H** in the Ubuntu file manager to see it.
  3. Replace the placeholder after `GOOGLE_BOOKS_API_KEY=` with the key, without spaces or quotation marks.
  4. Do the same for `ADMIN_USERNAME` and `ADMIN_PASSWORD`, the name and first password of the admin account.
  5. Leave the database settings as they are. They already work on the laptop.
  6. Save the file and run `make up`. After later changes to `.env`, run `make down` and `make up` again.
- [x] Check with one test search that the Google Books key works
- [x] Test the start page and `make prod` with a new agent and the browser extension, then commit to `main`
- [x] Push `main` (Elias)

One sub agent does the items from `AGENTS.md` to the README. The main session then asks Elias for the key and the settings, checks the key without showing it, and starts the test.

**Gets:** Code, Environments, Deploy, AGENTS.md, README; `design/logo/shelved-favicon.svg`

**Test:** the start page shows the backend and the database as connected, a code change shows up on save, and the page also works in the container from `make prod`.

**Ask Elias:** to install the extension, create the Google Books key, fill in `.env` and push. `make setup` never overwrites an existing `.env`.

### Step 2: Railway setup (Elias)

Elias does this by hand after pushing step 1, to see if the deploy works. The main session gives the instructions below and waits until it is done. All other features go live together at the end, in step 32. This step works on the free trial, which gives [30 days and $5 of usage](https://docs.railway.com/pricing/free-trial).

**Create the project**

- [x] Connect your GitHub account to Railway. This also verifies the trial.
- [x] Set the default region in the [workspace settings](https://railway.com/workspace)
- [x] On the dashboard, click **New Project**, then **GitHub repo**, and pick the shelved repository
- [x] Choose **Add variables**, not **Deploy Now**, so the database can be added before the first start
- [x] On the project canvas, click **+ New** and add **PostgreSQL**
- [x] Open the app’s variables and add `DATABASE_URL` with the value `${{Postgres.DATABASE_URL}}`. If the database has another name, use that instead of `Postgres`.
- [x] In the same place, add `GOOGLE_BOOKS_API_KEY`, `ADMIN_USERNAME` and `ADMIN_PASSWORD`. The key can be the same as on the laptop, but the admin password should be a different one.
- [x] Click **Deploy** at the top of the canvas. Railway finds the Dockerfile by itself.

**Check the deploy**

- [x] When the app is running, open its settings, go to **Networking** and click **Generate Domain**
- [x] Open the address and check that the start page shows the backend and database as connected
- [x] Check in the app’s settings that `main` is the connected branch

**Protect data and costs**

- [x] Open the database, go to **Backups** and turn on **Daily**, if the trial offers it
- [ ] Before the trial ends, upgrade to Hobby in the same project. If it has already stopped, upgrade within 30 days, or Railway deletes the database.
- [ ] After upgrading, set the spending limit on the [usage page](https://railway.com/workspace/usage)

Passwords and the database address stay in Railway and never go into the repository.

Four choices are still open and are made during this step:

| Choice | Suggestion |
| --- | --- |
| Server region | EU West (Amsterdam), if most users are in Europe |
| Web address | The free Railway address first, an own domain can follow at any time |
| Backups | Daily, kept for 6 days |
| Usage above $5 | An email alert, so the app stays online. A hard limit takes the app and database offline. |

### Step 3: Base of the design

- [x] Add the CSS file with all color variables and the font Figtree
- [x] Add the logo and the favicon
- [x] Build the shared elements: buttons, round icon buttons, input fields with error texts, and the overlay with its three ways to close
- [x] Show all of them on the start page until step 5 replaces it

**Gets:** Design with the font, colors, Logo and Favicon, without the points about single features; `design/screens/main-page/colors-and-elements.webp`, `design/logo/`

**Test:** colors and shapes match the picture, and the overlay closes with the X, the Esc key and a click beside it.

### Step 4: Accounts

- [x] Add sign-up with username, password and the ALTCHA captcha
- [x] Limit new accounts to 5 per hour from the same internet connection. On Railway, the visitor’s address is in the header [`X-Real-IP`](https://docs.railway.com/networking/public-networking/specs-and-limits.md)
- [x] Add login, logout and staying logged in until 30 days after the last visit
- [x] Block further login attempts for 15 minutes after 10 wrong passwords
- [x] Add the eye icon to all password fields
- [x] Create the admin account when the app starts and there is none
- [x] Refuse every page and every backend call without a login, apart from the ones needed to log in, sign up and reset a password
- [x] Create the two test accounts and log in to all three accounts at their addresses (Elias)

**Gets:** Accounts, Keys and passwords; from Design, the points about login, sign-up and form errors; `design/screens/log-in-and-sign-up`

**Test:** both pages match the pictures, wrong input shows the red texts, and each address stays logged in after a reload. The unit tests cover the captcha check, the limit and the password rules.

**Ask Elias:** to create the test accounts and log in, because the browser extension leaves this to the user.

### Step 5: Main page and empty shelf

- [x] Add the menu bar with the logo, or the favicon on phones, and the profile button with its dropdown and “Log out”
- [x] Add the row with “Your shelf”
- [x] Draw the oak shelf without a back wall
- [x] Add zooming and panning, with the whole shelf visible and centered at the start on phones
- [x] Give each shelf an address with a fixed number

**Gets:** from Accounts, the point about the shelf address; from Design, the points about the main page, the menu bar, the dropdown and the shelf; `design/screens/main-page`, `design/screens/profile-menu/`, `design/arranging-preview/`, `design/oak.jpg`, `design/oak-upright.jpg`

**Test:** the page matches the pictures, a click on the logo leads back to the own shelf, and zooming and panning work with mouse and touch.

### Step 6: Settings and profile picture

- [x] Add the Settings overlay with changing the username and the password
- [x] Add uploading a profile picture, which is shrunk, saved in PostgreSQL and replaces the old one
- [x] Show the picture or the first letter of the username everywhere
- [x] Add deleting the own account, but not for the admin

**Gets:** Accounts, Profile pictures; from Admin page, the point about the admin account; from Design, the points about Settings and the profile button; `design/screens/profile-menu`

**Test:** change the username and back, upload two pictures one after the other, and check that the admin has no “Delete account”. Deleting an account is covered by unit tests, so no test account is lost.

### Step 7: Admin page and reset links

- [x] Add the entry “Admin” and the overlay with the user list and the search
- [x] Add deleting a user, with the question before it
- [x] Add creating and copying a reset link that works once and for 24 hours
- [x] Add the page for a new password and the page for old links
- [x] Refuse all admin actions in the backend for every other account

**Gets:** Admin page; from Accounts, the points about reset links and the admin; from Design, the points about the Admin overlay and the reset page; `design/screens/admin-page`, `design/screens/log-in-and-sign-up/`

**Test:** search a user, create two links for the same user and check that only the newer one opens the page, and check that a normal user cannot see the entry. Setting the new password and deleting a user are covered by unit tests.

### Step 8: Finding and adding books

- [x] Search by title, author and ISBN in Google Books and the German National Library at the same time, and show both in one list with two parts
- [x] Find the cover at Open Library, then at Google Books, and pick the spine color and the text color
- [x] Add the plus button and the overlay with search, results, details and “Edit”
- [x] Add “Type it in” for books that are not found
- [x] Save the book with owned or not, times read, rating, comment, a random height and, without a cover, a random plain color
- [x] Show the Google logo and the link next to everything from Google Books
- [x] Show added books as a simple row on the shelf until step 9

**Gets:** from Books, “Adding a book”, “Read mark”, “Books that are not owned”, “Rating and comment” and “Covers and books without one”; points 2 to 5 and the Google conditions from Book data and covers; from Design, the points about adding a book; `design/screens/add-a-book`

**Test:** add a German book, an English book, one by ISBN and one typed in without a cover.

### Step 9: Books on the shelf

- [x] Draw the rounded spines with color, title, thickness from the page count and the saved height
- [x] Add the highlight with title and author on hovering, at the same height for each board
- [x] Add the first tap on phones
- [x] Show small cover pictures with the narrow curved edge on the left

**Gets:** from Books, “On the shelf” and “On phones”; `design/arranging-preview`, above all `spine.js` and `spine.css`; `design/screens/main-page/`

**Test:** very thin and very thick books, a book without a page count, long titles, and hovering over books of different heights.

### Step 10: Arranging books

- [x] Add dragging books, tilting them and laying them down, with the rules from `arrange.js`
- [x] Make falling, leaning and sliding aside work, so no book floats or overlaps
- [x] Add holding a book on phones, with the shelf zooming in and moving along
- [x] Save the place and angle of every book
- [x] Put new books in a free spot, making room if needed, and highlight them

**Gets:** from Books, “On the shelf”, “On phones” and “Arranging books”; from Design, the point about where a new book lands; `design/arranging-preview`

**Test:** move, tilt, stack and take away books, reload, and compare with the preview. The unit tests cover the placing rules.

### Step 11: Search and full shelf

- [x] Add the search bar that highlights matching books, darkens the others and moves the view to a match
- [x] Add the number of books next to “Your shelf”
- [x] Stop adding books at 50, with the text “Your shelf is full.”

**Gets:** from Books, the points about the limit; from Design, the points about the search, the indicator and the full shelf; `design/screens/search`, `design/screens/full-shelf/`

**Test:** search a title, an author and something that does not exist, and try to add a book to a full shelf. The main session fills the shelf in the local database and empties it again afterwards.

### Step 12: Barcode scanner

- [x] Add the scan button on phones and the scanner in the overlay
- [x] Look up the scanned ISBN and show the book

**Gets:** from Books, “Adding a book”; point 1 from Book data and covers; from Design, the point about the “Add a book” overlay; `design/screens/add-a-book/phone-scan-the-barcode.webp`

**Test:** the scanner opens and closes, and a refused camera shows a clear message.

**Ask Elias:** to hold a real book in front of the laptop’s camera. The phone camera needs a secure address, so it is tried in step 32.

### Step 13: Opening a book

- [x] Add the 3D book that slides out of the shelf, turns, can be spun freely and goes back to its spot
- [x] Add opening the cover, turning pages with sound, and the arrow buttons and keys
- [x] Add the first page with title, author, rating, comment, marks and ISBN
- [x] Add the “Edit” button below the closed book, with the form for editing and deleting it

**Gets:** from Opening a book, “How it opens”, “First page” without the friends’ ratings, and “Building the animation”; from Books, “Adding a book”, “Read mark”, “Books that are not owned” and “Rating and comment”; `design/arranging-preview`, above all `book.js`, `book.css`, `sound.js`, `spine.js` and `spine.css`

**Test:** open a standing, a tilted and a stacked book, spin it, turn pages, close it, and check that it is back in the same place. Edit one book and delete another.

**Ask Elias:** to open a book and listen to the page-turning sound, because agents cannot hear it.

### Step 14: Quotes and notes

- [x] Add the quotes section with adding, changing and deleting
- [x] Add the private notes section after it
- [x] Add new pages automatically and turn to the page of a new entry

**Gets:** from Opening a book, “Favorite quotes”, “Notes” and “Writing, editing and deleting”; `design/arranging-preview`

**Test:** add enough quotes to fill more than one page, check the order by page number, and check that the notes section moves back.

### Step 15: Summary and excerpt

- [x] Show the summary from Google Books on the back of the book, with logo and link
- [x] Add the “Google Preview” button with Google’s viewer
- [x] Check how many of 30 German books have a summary or a preview

**Gets:** from Opening a book, “Summary and reading excerpt”; points 6 and 7 and the Google conditions from Book data and covers

**Test:** a book with a long summary, one without a summary, and one with a preview.

**Ask Elias:** whether everything stays as planned, if only few German books have a summary or a preview.

### Step 16: Notifications and friends

- [x] Add the Notifications overlay with the yellow number and the “New” labels
- [x] Add friend codes: showing, copying and renewing the own code, and entering another one
- [x] Add accepting and declining friend requests in the notifications
- [x] Add the friends list with removing a friend

**Gets:** from Friends and visits, “Becoming friends”; from Design, the points about notifications and the Friends overlay; `design/screens/profile-menu`

**Test:** the first test user sends a request, the second accepts it. Then remove the friend, decline a request, and become friends again.

### Step 17: Visiting friends’ shelves

- [x] Open a friend’s shelf with their picture and name, searching and opening books, but not moving them
- [x] Show the friend’s comments and quotes, but never their notes
- [x] Add likes for quotes, with the number and the names
- [x] Refuse the shelf to users who are not friends, in the backend too

**Gets:** from Friends and visits, “Visiting a shelf”; from Opening a book, “Favorite quotes”, “Notes” and “In another user’s book”; from Design, the points about friends’ shelves; `design/screens/borrowing` for the shelf row

**Test:** visit in both directions, like a quote and take it back, and open the shelf address of a user who is not a friend.

### Step 18: Friends’ ratings

- [x] Show the average, the number and the list of ratings on the first page
- [x] Count all editions with the same title and author as one book

**Gets:** from Books, “Rating and comment”; from Opening a book, “First page”

**Test:** both test users rate two editions of the same book, and a rating from a user who is not a friend does not count.

### Step 19: Wishlist

- [x] Add the switch between “Shelf” and “Wishlist” when adding a book
- [x] Add the wishlist overlay with both shop links, “Edit links” with “Remove from wishlist”, and the button that puts a book on the shelf
- [x] Add the entry in the dropdown and the button on friends’ shelves

**Gets:** Wishlist; from Design, the points about the wishlist and the full shelf; `design/screens/wishlist`

**Test:** open both links for several real books, one of them without an ISBN, set an own link and clear it, and look at a friend’s wishlist.

### Step 20: Borrow requests

- [x] Add the request button next to the title on the shelf and below the closed book
- [x] Add taking a request back, and accepting or declining it in the notifications
- [x] Block requests for books that are not owned or already lent, and when the own shelf is full

**Gets:** from Lending and borrowing, “Requesting a book” and “Answering a request”; from Design, the points about borrowing and the full shelf; `design/screens/borrowing`, `design/screens/full-shelf/`, `design/screens/profile-menu/`

**Test:** request, take back, request again and decline. Accepting is tested in step 21.

### Step 21: Lent and borrowed books

- [x] Show a lent book faded on the owner’s shelf, with the name of the borrower
- [x] Put the book on the borrower’s shelf with the purple border, also above the limit if it was requested earlier
- [x] Give the borrower an own rating, comment and read mark, and let them add quotes and notes
- [x] Block deleting a book while it is lent
- [x] Keep a book lent when the two users stop being friends

**Gets:** from Lending and borrowing, “Answering a request” and “While a book is lent”; from Opening a book, “Favorite quotes” and “Notes”; from Design, the points about borrowing and the indicator; `design/screens/borrowing`

**Test:** the second user lends a book to the first. Check both shelves, move the borrowed book, and write a quote and a note in it.

### Step 22: Giving books back

- [x] Add marking a book as given back, for the owner and the borrower
- [x] Ask the borrower whether to keep it as “read, but not owned”
- [x] Keep the borrower’s quotes in the owner’s book and their notes for later
- [x] Handle lent books, quotes and likes when an account is deleted

**Gets:** from Lending and borrowing, “Giving a book back” and “Deleted accounts”; from Design, the points about giving back

**Test:** give a book back once from each side, with both answers to the question. Deleted accounts are covered by unit tests.

### Step 23: Coins

- [x] Add the balance, with 1,000 coins for new users and for the accounts that already exist
- [x] Pay coins for every action in the table and remember what has already paid
- [x] Show the coin and the balance in the menu bar. The button opens the shop from step 25 on

**Gets:** Coins; from Design, the point about the balance; `coins.js` and the coin from `design/wheel-of-fortune`

**Test:** add, read, rate and quote a book, then delete it and add it again, and check the balance each time.

### Step 24: Wheel of Fortune

- [x] Add the wheel button and the overlay with the wheel
- [x] Draw the prize in the backend and save it at once
- [x] Add the daily free spin, the countdown and the respins

**Gets:** Wheel of Fortune; from Design, the point about the wheel button; `design/wheel-of-fortune`, `design/screens/wheel-of-fortune/`

**Test:** spin until every kind of prize came up once, and check the balance, a respin and the countdown.

**Ask Elias:** to spin once and listen to the sounds.

### Step 25: Shop and random covers

- [x] Add the shop overlay with the random cover and the wheel spin
- [x] Add unboxing, with the pattern drawn and paid for in the backend
- [x] Add “Change cover” with the original cover and all unboxed ones
- [x] Show the patterns with their labels on the shelf, on the book and in small pictures
- [x] Add the button “Unbox a cover” to the form for typing in a book

**Gets:** from Shop, the table and the point about covers, “Unboxing covers” and “Building the cover patterns”; from Books, “Covers and books without one”; from Design, the points about the shop; `design/cover-patterns`, `design/screens/shop/`, and `public/js/unbox.js` from [music-hub](https://github.com/cide0/music-hub)

**Test:** unbox two covers, put one on a book, move it to another book, go back to the original cover, buy a wheel spin, and check the gray buttons without enough coins.

### Step 26: Shelf space and shelf types

- [x] Add buying sections for 25 more books each
- [x] Add the dark wooden shelf and the plastic shelf with the color panel
- [x] Add switching between the owned shelves, and show everything to visitors

**Gets:** from Shop, the table and the points about shelf space, shelf types and visitors; from Design, the points about switching shelves, new sections and the view on phones; `design/screens/shop`

**Test:** buy two sections and move books into them, change the shelf and its color, and visit this shelf as the friend.

### Step 27: Plant pots and cacti

- [x] Add buying, dragging, putting away and placing decorations again
- [x] Place them only where there is enough space, and never over books
- [x] Show “Put away a decoration to make room.” when a new book finds no space

**Gets:** from Shop, the table and the points about decorations; from Books, “Arranging books”; from Design, the points about plant pots and cacti; `design/shelf-decorations`, `design/screens/shop/`, `arrange.js` from `design/arranging-preview/`

**Test:** place several decorations between books, put one away and place it again, and fill a shelf until the message appears.

### Step 28: Dog bed and wiener dog

- [x] Add the bed in front of the shelf, with dragging and “Put away”
- [x] Add the dog that sleeps, gets up, walks, turns and goes back
- [x] Add petting, for friends too

**Gets:** from Shop, the table and the point about the dog; from Design, the points about the dog; `design/shelf-decorations`, `design/screens/shop/`

**Test:** watch the dog for several minutes, pet it asleep and walking, move the bed, and visit it as the friend. A second dog cannot be bought.

### Step 29: Create a cover

- [x] Add the page “Create a cover” with shapes, colors, fonts, the label and undo
- [x] Save finished covers as JSON, checked and paid for in the backend
- [x] Show own covers in “Change cover”, on the shelf and on the book
- [x] Add the button “Create a cover” to the form for typing in a book and to “Change cover”

**Gets:** Own covers, without the points about the animation; from Books, “Covers and books without one”; `design/cover-maker`

**Test:** design all three parts, make the cover, put it on a book with a long title and a summary, and move it to another book.

### Step 30: Making a cover

- [x] Add the animation with its sounds and “Skip”
- [x] Load three.js only when a cover is made

**Gets:** Own covers; `making.js`, `making-sound.js`, `parts.js` and `patterns.js` from `design/cover-maker`

**Test:** make one cover and watch the whole animation, skip it for another, and turn the finished book.

**Ask Elias:** to watch it once and listen to the sounds.

### Step 31: Final check

- [x] Go through all features from step 4 to step 30 once more, with a new test agent for each group: accounts and admin, books and shelf, friends and lending, coins and shop, covers
- [x] Check with a new agent that the backend refuses everything a user is not allowed to do, and that no key or password is in any commit
- [x] Check that the README describes the finished app
- [x] Run `make test`, and check the app in the container from `make prod`

**Gets:** each agent gets the parts of the plan for its group. The security check gets Accounts, Admin page, Friends and visits, Keys and passwords.

**Test:** this step is the test. Problems are fixed as in every other step.

### Step 32: Go live (Elias)

- [x] Look through the finished app on the laptop
- [x] Push `main`. Railway then deploys all features at once
- [x] Open the live site, log in as admin, and create a normal account
- [x] On the phone, try the barcode scanner, “Google Preview”, arranging books and all sounds
- [x] Make the repository public and add the first version tag, for example `v1.0.0`, so the badge in the README works

**Ask Elias:** this step is done by hand. The main session gives the instructions and fixes what does not work, and Elias pushes again.

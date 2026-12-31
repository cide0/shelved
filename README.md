<p align="center"><img src="./frontend/public/shelved-favicon.svg" alt="icon" width="80"/></p>
<h1 align="center">shelved</h1>
<p align="center"><img src="https://img.shields.io/github/v/tag/cide0/shelved?label=latest%20version&style=flat-square"/></p>

**Please note:** This repo and all of its content have been created 100% by AI (Claude Opus 5.6).

**shelved** is a web app for the books you own and have read, made for you and your friends. You put your books on a shelf that looks real, arrange them the way you like, open them, and keep your ratings, favorite quotes and notes in them. You visit the shelves and wishlists of your friends, borrow books from them and lend them yours, and challenge them to guess from which books your quotes are. With what you do and the reading goals you reach, you earn coins, win more on a daily wheel of fortune, and spend them on random covers, covers you make yourself, more shelf space, other kinds of shelves, plants and a dog.

It uses Google Books (https://books.google.com) and the German National Library (https://www.dnb.de) to find books, Hardcover (https://hardcover.app), Open Library (https://openlibrary.org) and Google Books to find their covers, and Hardcover to recommend books. What is sent to them is described under "Data".

The app has its own PostgreSQL database, which runs next to it in Docker.

## Current Features

### Accounts

- **Sign up:** Create an account with only a username and a password. You are logged in right away and don't have to confirm anything.
  - Each username exists only once, no matter how it is capitalized. It has up to 20 characters. Invisible characters are left out.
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
- **Log out:** "Log out" is in the menu of the profile button. It logs you out in this browser. Your other devices stay logged in.
- **Only with an account:** Without a login, every address except a reset link leads to the login page. A button there leads to the sign-up page, and another one back.
- **Admin account:** The app creates it when it starts and there is no admin yet, with the name and password from `.env`. Later changes in this file don't change the account. The admin can change the name and the password in the app, but can't delete the account. What only the admin can do is described under "Admin page".

Notes: At most 5 accounts per hour can be created from the same internet connection. The check for robots is valid for 10 minutes, after that you tick the box again. Wrong passwords count for 15 minutes, and a successful login or a restart of the app clears them.

### Settings

"Settings" is in the menu of the profile button.

- **Profile picture:** "Upload picture" lets you choose a JPEG, PNG or WebP picture. It is saved right away and replaces your old one.
  - The app cuts out the middle of your picture as a small square and shows it as a circle. Photos from phones are turned the right way.
  - All logged-in users can see your picture. Without one, you have a circle with the first letter of your username.
- **Username:** Type a new name and click "Save username". The same rules as for signing up apply. You log in with the new name from then on, and somebody else can take your old one.
  - You can also change only the upper and lower case of your name.
- **Language of recommended books:** Choose English or German. It is saved right away and is English at first. What it changes is described under "Recommendations".
- **Your usual bookmark:** Choose which of your bookmarks sticks out of the books you are reading. It is saved right away. Books for which you have chosen another one keep it, see "Opening a book".
- **Password:** Enter your current password and a new one, and click "Change password". This logs you out everywhere else, only the browser you are using stays logged in. A reset link that you haven't used stops working.
  - Wrong passwords count for the same limit as at the login, so after 10 of them you have to wait for 15 minutes.
- **Delete account:** The app asks you once more before it deletes your account with your picture, your shelf, your wishlist, everything you wrote in your books, your friendships, your coins and everything you bought with them for good. After that, you are back on the login page. This also works while books are lent, see "Borrowing books". The admin account doesn't have this button.

Notes: A picture can have up to 20 MB and 50 megapixels. Other formats, such as HEIC or GIF, don't work, but iPhones turn their photos into JPEG themselves. You can replace your picture, but not remove it.

### Admin page

"Admin" is in the menu of the profile button, right above "Settings". Only the admin account has it, and the app refuses these actions for everybody else.

- **List of users:** Shows all users with their profile picture and username, sorted from A to Z.
  - The search field at the top finds users by a part of their username. Upper and lower case don't matter.
- **Reset link:** The round button with the key creates a link that lets this user set a new password. It appears below the username, and the button next to it copies it, so you can send it to the user.
  - A new link for the same user replaces the older one, which stops working at once.
  - The link starts with the address you have open at that moment. Create it on the live site if the user should open it there.
- **Delete a user:** The red trash can asks you once more before it deletes the account with its picture, its shelf, its wishlist and its friendships for good. The user is logged out everywhere. What happens to lent books is described under "Borrowing books".

Notes: You see a link only until you close the overlay. After that, you can create a new one. The admin account itself has no trash can.

### Adding books

The round button with the plus in the menu bar adds a book to your shelf or to your wishlist.

- **Search:** Type a title, an author or an ISBN, or a mix of title and author. Then press the button with the magnifying glass at the end of the field, or Enter. For a very short title, add the author, for example "Es King".
  - It always asks Google Books and the German National Library, which knows nearly all books from Germany, at the same time. The books from Google Books are at the top, those from the library are below with their own heading.
  - Each part starts with 5 books. The button below them, for example "Show 15 more", shows the rest.
  - Books from Google Books have a link to the book there. They keep the order in which Google sends them, so books about a novel can come before the novel itself.
  - Books from the library start with exact titles, then come the books with the most editions. Of each book, the newest edition is at the top. If you type the full name of an author, you see one edition of each of their books first. Translations are also found by their original title.
  - If both have the same edition, you see it once. Only if Google Books doesn't know the number of pages, but the library does, it is in both parts.
  - A part in which nothing fits is left out. If one of the two is slow or can't be reached, you only see the books of the other one. Press Enter to ask both again.
  - An ISBN works with 10 or 13 digits, with or without hyphens. If a digit is wrong, a short red text tells you so.
  - Books that are already on your wishlist have the label "On your wishlist".
- **Scan the barcode:** On phones, the round button next to the search field opens your camera. Hold the barcode on the back of the book inside the purple frame. As soon as the app has read the ISBN, the camera stops and the search starts.
  - If there is exactly one result, you see its details right away, and the arrow at the top left leads to the search. Otherwise you see the list. If nothing is found, "Type it in" opens the fields with the ISBN already filled in.
  - Only the barcode with the ISBN counts, which starts with 978 or 979. If the camera only sees others for a while, such as the one with the price, a short text tells you so.
  - Your browser asks you first if shelved may use the camera. It only runs while the scanner is open and the page is visible.
  - The picture never leaves your phone.
  - If the camera can't be used, a short text says why and what you can do. **Type in the ISBN** leads back to the search field.
- **Add this book:** Click a result to see its details, and "Add to shelf" or "Add to wishlist" to add it. With "Edit" you can change the title, the author, the ISBN and the number of pages first.
  - If you enter the ISBN of another book, the cover changes with it, and the link to the old book at Google Books disappears.
  - The arrow at the top left leads back to your results.
- **Drag a result:** On phones, drag a book to the right to put it on your wishlist, and to the left to take it off again. The search stays open, so you can add several books. If something can't be saved, for example because your wishlist is full, a red text below the book says so.
- **Type in a book:** "Type it in" lets you enter a book yourself. Title and author are required, the ISBN and the pages are not. If you searched for an ISBN, it is already filled in. It goes away when you search for something else, unless you changed it.
- **Shelf or wishlist:** The switch below the details decides where the book goes. It starts with "Shelf". For the wishlist, there are no own details to fill in, and your wishlist opens afterwards with the new book at the top.
- **Your own details:** For each book on your shelf, you can save if you own it, if you are currently reading it or want to read it, how many times you have read it (up to 99), a rating from half a star to 5 stars and a comment with up to 500 characters. All of them are optional.
  - You can mark several books as "I’m currently reading this book" or "I want to read this book" at the same time, but each book only as one of the two. You can't mark a book as "I want to read this book" once "Times read" is above 0, and raising it takes either mark away. If you are reading the book again, you can mark it as "I’m currently reading this book" once more. This mark also goes away when you lend the book.
  - When you mark a book as currently reading, you can say what page you are on, wherever you do it: in the form, in the list with all books, and by dragging a row there on phones. The number is the same small field with a minus and a plus everywhere. If you don’t change it, you start at 0. Only you can see the page number.
  - A short text below the comment tells you when you come close to the limit.
  - Ratings go in steps of half a star. Click the left half of a star for a half, for example 3.5, and the right half for the whole star. The number at "Your rating" tells you what you have chosen.
  - With a mouse, the stars show what a click would give. On phones, you can also slide your finger over the stars, and lift it where you want to stop.
  - Another click on the same half takes your rating back.
- **Cover:** The app looks for the cover at Hardcover first, then at Open Library, and then at Google Books. While it looks, a small circle turns on the empty cover. If there is none, you see a plain cover with the title.
  - A very small picture from Hardcover is only used if the other two have no cover. From Google Books, it takes the larger picture if there is one, so that the cover looks sharp.
- **Color:** The book on your shelf gets the strongest color of its cover, and a large area counts more than a small one. If the cover is almost only white, gray and black, it gets the most common of these. Books without a cover get one of six colors by chance.
- **Full shelf:** If your shelf is full, "Add to shelf" is gray and "Your shelf is full." appears in red below it. You can still add books to your wishlist. If the shelf only became full while you were adding a book, for example in another window, the text appears after you click the button.
  - If there would be room without your decorations, the text is "Put away a decoration to make room." instead. The book isn't added then, and everything you typed in stays.

Notes: Your shelf holds up to 50 books at first, including those you have borrowed, and more with each extension you buy in the shop: 25 with one at the side, and 10 with one on top. The search shows up to 20 books from Google Books and 30 from the library. Not every book has a cover, a year or a number of pages there. How you change or delete a book is described under "Opening a book". The scanner needs a secure address that starts with `https://`, only `localhost` works without it. Computers don't have the button for it.

### Your shelf

- **Main page:** After the login, you see your own shelf. It is made of oak, has three compartments and no back wall. You see it from the left and a little from above, also when it gets longer or higher. In the shop, you can make it longer and higher and get other kinds of shelves, decorations and a dog, see "Shop".
- **Menu bar:** It has the logo, your coins and the round buttons for the wheel, recommendations, a new book and your profile. On computers, the bar is at the top of the page, with the logo on the left side and everything else on the right side. On phones, it is at the bottom, below the shelf, everything is spread evenly over its width, the plus is between your coins and the recommendations, and your coins are a round button too, with only a coin on it. The wheel has no button there, as it is in the shop.
  - The logo always leads back to the start of your own shelf. On phones, the small icon of the app takes its place.
- **Number of books:** Next to "Your shelf" you see how many books you have and how many fit on your shelf, for example "48 / 50". Books you have borrowed count too, and so do your own ones that are lent. Each side extension from the shop makes room for 25 more, and each top extension for 10 more. If you put one away in the shop, this room is gone until you place it again. The number can go above the limit, for example "51 / 50", when you put an extension away, or as described under "Borrowing books".
- **Search your shelf:** Type a title or an author into the search field above the shelf. The books that match are highlighted while you type, and everything else on the shelf gets darker.
  - You can mix words from the title and the author, in any order, and parts of words are enough. Upper and lower case, accents and punctuation don't matter, and "Müller" is also found as "Muller" or "Mueller".
  - If none of the matching books is visible, the view moves to one of them.
  - If nothing matches, a small note says "No matching books".
  - The X in the field or the Esc key ends the search. It also ends when you add a new book.
- **Books you are reading:** A book that you have marked as currently reading shines in purple like a holo collector's card: it has a smooth foil with wide, soft bands of violet, pink and blue, and a gentle light across them. On the shelf, the foil stands still, so that the title is as sharp as on other books. When you have taken the book off the shelf, the colors slowly flow while it is closed, and they move with the book when you turn it. If your device is set to reduce motion, they only move while you turn the book. The title and the author are on top of the foil on every side, except on a cover from the internet, where they are a part of the picture. The book keeps shining when you move it. The label "Currently reading" is below its title and author when you move the mouse over it, or tap it on phones. Your friends see it too.
- **Page and bookmark:** A bookmark sticks out of every book you are reading, about where your page is in the book. If the book stands on its head, the bookmark is pushed in all the way. Your friends see it too, but not the number of the page.
  - Move the mouse over the book, or tap it on phones, to see your page below its title. The minus and the plus turn one page, or many if you hold them, and you can type a number. It is saved by itself.
  - A new page counts for your goal for pages per day, see "Tasks". How to change the bookmark is described under "Opening a book".
- **Your top 5 books:** The round button with the star, to the right of the search field, next to the one with the list, opens your five favorite books. Click "Choose a book" to fill the next place with a book from your shelf, which you can search by title or author. Borrowed books can be chosen too. Click a book in the list to take it off the shelf, as described under "Opening a book". If it is not visible at the moment, the view moves to it. Drag a book to another place to change the order, or use the arrows. On phones, hold your finger on the book for a moment first. The X takes a book off the list. Everything is saved right away, and your friends can see the list on your shelf. A book that leaves your shelf also leaves the list, and the others move up. This also happens when you give a borrowed book back.
- **Your books as a list:** The round button with the list, directly to the right of the search field, shows all books on your shelf below each other, sorted by title. Books you have borrowed or lent are in the list too, and say so. The covers of books you are currently reading shine in purple here too, with the same holo foil on them, and the label "Currently reading" is below the author. The search field at the top works like the one above the shelf, but only searches the list. A number next to the title shows how many books are in the list, also while you search or filter. Click a book to take it off the shelf, as described under "Opening a book". If it is not visible at the moment, the view moves to it.
  - **Filters:** The buttons below the search field show all books, or only the ones you want to read, have read or own. One of them is chosen at a time, and it is "All" each time you open the list. "Owned" leaves out books you don't own or have only borrowed. The filters also work together with the search.
  - **Menu of a book:** The three dots at the right of each row open a small menu, which comes from the bottom of the screen on phones. There you can switch on and off if you own the book, are currently reading it or want to read it, and change how many times you have read it. The rules are the same as in **Edit**, and every change is saved right away. If something can't be saved, a red text says so, and the old state comes back. A click elsewhere, the Esc key or, on phones, the X closes the menu.
    - After you have read a book for the first time, a small window asks "How was it?". You can give it a rating and a comment there, or click **Skip**.
    - **Edit book** opens the same fields as **Edit** below an opened book. You can delete the book there too, and you are back in the list afterwards.
    - **Delete book**, in red at the bottom, asks you once more before the book is gone for good. After that, you are still in the list. While a book is lent, you can't delete it, and a borrowed one doesn't have this entry.
    - A borrowed book has no "I own this book", and for a lent one it can't be changed. For a book you gave back, the menu only asks whether you keep it, see "Borrowing books".
  - **Drag a row:** On phones, drag a book in the list to the right to mark it as currently being read, and to the left to remove that mark. The field that appears next to it says what will happen, and gets its color as soon as you have dragged far enough to let go. A direction that would change nothing hardly moves.
  - On phones, the search field of the shelf and the buttons next to it are below "Your shelf", or next to it when you hold the phone sideways.
- **Your books:** You see their rounded spines, with the title from bottom to top.
  - A new book stands in a free spot near the top left. It has a purple frame until you click or tap anything. Zooming and moving the view don't take the frame away. The view shows the whole shelf again, so that you can see it. On a shelf with extensions, the first part fills up first, then the side extensions, and then the top extensions. If no spot is wide enough, the other books slide together. If that is not enough either, the app stands up tilted and then lying books on one board, in the same order.
  - Books you added before you could arrange them stand in a row, in the order you added them.
  - Books with more pages are thicker. Everything below about 60 pages has the same smallest size, and everything above about 570 pages the same largest one. Books without a number of pages are drawn as if they had 200.
  - The height of a book fits its original cover: a slim cover makes a high book, and a square one a low book. It stays the same with an unboxed or own cover. Books without an original cover get a random height when you add them and keep it.
  - The whole title is always there. Long titles get several rows, and smaller letters if they need them. Very long words are divided with a hyphen.
  - With an unboxed cover, the spine shows its pattern. With an own cover, the spine and the title look the way you made them. The title always has a color that is easy to read on the design behind it, with a thin outline where the design is light and dark.
- **Lent and borrowed books:** A book you have lent stays in its place, but looks faded. A book you have borrowed looks like all others. They are described under "Borrowing books".
- **Move a book:** Drag it with the mouse to any place on the shelf, also into an extension. If you let it go in the air above the shelf, it lands on the highest board below. A dashed outline shows where it will land. On phones, hold a book for a moment to pick it up. A normal swipe moves the view, also when it starts on a book.
  - Books never overlap. If you drop a book into a row, the others slide aside and keep their order.
  - No book floats: it falls down onto the board or the books below it. If more than half of a standing book would hang over the edge of those books, it lands next to them.
  - If you pull a book out of a pile, the books above it fall down.
  - The Esc key puts a book back while you are still dragging it.
  - At the edge of the shelf area, the view moves along. On phones, the shelf also gets bigger while you hold a book. Tap an empty spot to go back to the view you had before.
- **Tilt a book:** After you moved or held a book, it has a round handle. Drag the handle to turn the book. When you let go, the book leans against the next book or the side of the shelf. If there is nothing to lean on, it falls flat, also later when you move the book it leans on.
- **Lay a book down:** The button "Lay down" below a book you moved or held lays it on its back, so that you can read the title from left to right. "Stand up" stands it up again.
  - You can stack lying books. If more than half of a lying book hangs over the one below it, it tips down, unless it lies on two books.
  - If there is no room, a short message tells you so.
- **Decorations:** You can put decorations from the shop between your books, for example a plant pot, a lava lamp or a globe. Drag them like books, with the mouse or after holding them for a moment on phones. A dashed outline shows the closest gap on that board that is wide enough.
  - They always stand on a board and never move a book. If there is no gap, they turn gray, and go back to their place when you let go.
  - Books stop in front of them, as at the side of the shelf. No book slides through them, lies on them or leans on them: a book you tilt towards one lies flat next to it.
  - Click or tap one to see its name and the button **Put away**. You can place it again for free in the shop.
  - If a borrowed book has no place because of them, a note on the shelf says "Put away a decoration to make room." The book gets its place as soon as there is room.
- **Wiener dog:** The long-haired wiener dog from the shop lives in front of your shelf, which moves up a little to make room for its bed. It sleeps there until you click it. Then it wakes up, enjoys being petted in its bed, jumps out, walks around, looks at you, goes back to its bed and sleeps until the next click.
  - Click or tap the dog to pet it: it wags its tail, and hearts come up. If it is asleep, it wakes up and is petted in its bed first, and then it jumps out. If it is walking, it stops for you. It goes on for as long as you hold it or stroke it with the mouse or your finger.
  - Drag the bed to the left or right to move it, on phones too, where you don't have to hold it first. At the edge of the shelf area, the view moves along. If the dog is out for a walk, it finds its way to the new place.
  - Click or tap the bed to give the dog a name with up to 30 characters, or to change it. An empty field takes the name away. **Put away** is there too. The dog goes with its bed and keeps its name, and you can place both again for free in the shop. While the dog is asleep, click the edge of the bed, as a click on the dog wakes it.
  - Move the mouse over the dog to see its name close above the middle of its back. On a touchscreen, it appears there for a moment when you pet the dog. A name that is too wide to fit between the tail and the head is just above them. Your friends see it too.
  - A search makes both darker, like the rest of the shelf.
  - The dog rests while a window or a book is open. If your device is set to reduce motion, it sleeps all the time, also after a click, and you still see a heart when you pet it.
- **With the keyboard:** Press Tab until a book has a frame. Enter or the space bar opens it. The left and right arrow keys move it along the board, also into the next extension, up and down to another board. On the round handle, left and right tilt the book.
  - The decorations come after the books. The arrow keys move them to the next gaps, Enter opens the small window with "Put away", and Esc closes it.
  - Then come the dog bed, which works the same way with the left and right arrow keys, and whose window also has the field for the name, and the dog, which shows its name. Enter wakes or pets it.
- **Title and author:** Move the mouse over a book to highlight it and to see its title and author, and if you are currently reading it, with the page you are on. They appear just below the board, at the same height for all books on it, and have the same size at every zoom.
  - If there is no room below the board, they appear just above the highest book on it. If you have zoomed in so far that there is no room there either, they are at the bottom of the screen and cover a part of the books.
  - Where there is little room, long titles get wider instead of higher. If a title or an author still doesn't fit, it ends with three dots.
  - On phones, tap a book. It stays highlighted until you tap somewhere else or move the view. A second tap on the book, or a tap on its title and author, opens it. Wait a moment before the second tap, as two quick taps zoom. If you just miss a thin book, the closest one counts.
- **Zoom:** Turn the mouse wheel or use two fingers on a trackpad. On phones, you pinch with two fingers. The place under the mouse or between your fingers stays where it is.
  - On phones, you can also tap twice quickly anywhere on the shelf or beside it, also on a book. This makes the shelf bigger around that place. Two more quick taps show the whole shelf again, also after you have zoomed in with two fingers. Only on the dog and its bed, quick taps don't zoom.
  - Only the shelf gets bigger, not the menu bar or the text.
  - The page always starts with the whole shelf in the middle, no matter how many extensions it has. On phones held upright, it is close to the search field instead, with the free space below it.
  - You can zoom out again until you see the whole shelf.
- **Move the view:** When you don't see all of the shelf, hold the mouse button beside the books and drag, or swipe with one finger. You can't move further than to the edges of the shelf. In a low window, though, you may only see the inside of an empty compartment and no wood.
  - When you change the size of the window or turn your phone, the same part of the shelf stays in the middle.
- **Profile button:** The round button at the right end of the menu bar shows your profile picture, or the first letter of your username. Its menu opens when you move the mouse over it, click it or tap it on phones, where it opens upwards.
  - After a click or tap, it stays open until you click beside it, click the button again or press the Esc key.
  - Its entries, such as "Wishlist" and "Friends", open on top of your shelf. The X, the Esc key or a click beside them closes them again.
  - A small yellow number at the button shows how many new notifications you have.
- **Coins:** To the left of the round buttons, you see how many coins you have. On phones, there is only a round button with a coin, and the shop shows how many you have. This button has a purple border there while a spin on the wheel is waiting. How you earn them is described under "Coins". A click opens the shop, see "Shop".
- **Wheel button:** On computers, the round button with the wheel, next to your coins, opens the wheel of fortune. It has a purple border while a spin is waiting. On phones, you open the wheel in the shop. See "Wheel of Fortune".
- **Address:** Each shelf has its own address with a fixed number, for example `/shelf/7`. It stays the same when you change your username. All other addresses, except a reset link, lead to your own shelf.

Notes: Each change on your shelf is saved right away. If that doesn't work, a message says so and the app tries again every few seconds, as long as you stay on your shelf. If you change your shelf in two windows at once, books can end up in the same place. The app then finds a new place for one of them the next time you open the page. If a decoration is in the same place as a book, the book stays, and the decoration moves to the closest gap or is put away. If the new place of a decoration can't be saved, it goes back to where it was. The dog bed stays where you put it, and the app keeps trying to save it.

### Visiting a shelf

You can visit the shelves of your friends. They look and work like your own shelf, but you can't change anything there.

- **Open a friend's shelf:** Click a friend in "Friends". The logo or the back button of your browser leads back to your own shelf.
  - Instead of "Your shelf", you see the profile picture and the name of your friend, for example "Anna's shelf".
  - Each name is a normal link, so you can also open the shelf in a new tab.
- **Their kind of shelf:** You see the shelf as your friend does, with its extensions, its wood or its color, and with the decorations on it. What else they have bought or put away stays hidden.
- **Pet their dog:** If your friend has a wiener dog, it lives in front of the shelf here too. Click or tap it to pet it. If it is asleep, it wakes up, is petted in its bed and then jumps out. If it has a name, you see it when you move the mouse over the dog or pet it with a finger. Only you see this, and the dog does something else on each screen. You can't move its bed.
- **Look around:** Search, zoom, and the title and author of a book work as on your own shelf. The search only finds the books of your friend. Books that your friend is currently reading shine in purple and have the label "Currently reading" as on your own shelf, also in the list. They keep shining when you open them. The bookmark of your friend sticks out of them, only roughly at the right place, and you can't pull it out.
- **Open a book:** You can take books off the shelf, turn them around, look inside and leaf through them. You see your friend's rating, comment and quotes, but never notes. This also works for books your friend has borrowed, even if you don't know their owner. How to like a quote and what the average rating means is described under "Opening a book".
- **Borrow a book:** Next to the title and author of a book, and below the closed book, there is the button **Request to borrow**. Once you have asked for a book, the label "Requested" is below its title and author. Borrowing is described under "Borrowing books".
- **See their wishlist:** The round button with the gift next to the name opens the wishlist of your friend. There you can also mark a book that you are getting for them, without them seeing it. It is described under "Wishlist".
- **See their top 5 books:** The round button with the star, to the right of the search field, next to the one with the list, shows the favorite books of your friend in their order. Click one of them to take it off the shelf. You can't change anything in the list.
- **See their books as a list:** The round button with the list, directly to the right of the search field, shows all books on the shelf of your friend, sorted by title. You can search and filter the list and click a book to take it off the shelf, as on your own shelf. The menu with the three dots only has what you can do there: ask for the book, take your request back or mark it as given back. Otherwise it says that the book is lent out or not available to borrow. It is described under "Borrowing books". On phones, you can also drag a book to the right to ask for it, and to the left to take your request back or to mark the book you have borrowed as given back. Books you have asked for have the label "Requested".
- **Add a book:** The button with the plus still adds a book to your own shelf, and takes you there afterwards. If your shelf is full, or only your decorations leave no room, you see that below "Add to shelf" after you click it. A book for your own wishlist can be added here too.

Notes: You can't move, edit or delete books on a friend's shelf, or write in them. Your friends don't see that you visited them. If you open the address of a shelf that doesn't exist or doesn't belong to a friend, a short text says that there is no shelf for you, and a button leads back to yours. When a friendship ends, both of you can't open each other's shelves and wishlists from that moment on.

### Wishlist

The wishlist is for books you want to have. "Wishlist" is in the menu of the profile button, right below "Quote Offs".

- **Add a book:** Click the button with the plus, choose a book and set the switch to "Wishlist". This also works while your shelf is full. A book that is already there isn't added a second time.
- **Your books:** You see the cover, title, author and number of pages of each book, with the newest one at the top. If something about a book comes from Google Books, there is also a link to it.
- **Links to the shops:** "Amazon" and "Thalia" below a book open it at Amazon (https://www.amazon.de) or Thalia (https://www.thalia.de) in a new tab. The app creates both links by itself.
  - With an ISBN, the Amazon link searches for exactly this edition, and the Thalia link opens the book itself. If Thalia doesn't sell this edition, you see its homepage instead.
  - Without an ISBN, both links search the shop for the title and the author.
- **Menu of a book:** The three dots at the right of each row open the same small menu as in the list of your books, with "Add to shelf", "Edit" and "Remove from wishlist".
- **Edit links:** A click anywhere on a book, except on its links and the dots, or "Edit" in its menu lets you replace both links with your own ones, for example if you want another edition. Clear a field to get the automatic link back.
  - A link has to start with `https://` and can't contain a username or a password. If something is wrong, a short red text below the field tells you.
- **Put a book on your shelf:** "Add to shelf" in the menu moves a book from your wishlist to your shelf. It is saved as owned and not read yet, and you can change that with **Edit** as for every other book. It keeps the cover it has on your wishlist.
  - The wishlist stays open, so you can add several books. After you close it, all of them have a purple frame on your shelf until your next click or tap. If you are on the shelf of a friend, you see the frames when you get back to your own shelf.
  - If your shelf is full, "Your shelf is full." appears in red below the book, and it stays on your wishlist. The same happens with "Put away a decoration to make room."
- **Remove a book:** "Remove from wishlist" in the menu removes a book, and the app asks you once more before. The same button is below the fields of "Edit links".
- **Drag a book:** On phones, drag a book to the right to put it on your shelf, and to the left to remove it, like in the list of your books.
- **Wishlists of friends:** On the shelf of a friend, the round button with the gift next to the name opens their wishlist. You see the same books and links as they do, and can't change them.
  - A click anywhere on a book, except on its links, takes it out of the list, just like a recommended book: you can turn it and look at it from close up, read the summary on its back, and put it on your own wishlist or take it off again. It can't be opened. See "Recommendations".
- **Get a book for a friend:** If you want to give your friend one of the books, switch on "I'm getting this" in the menu with the three dots. The other friends of your friend then see that the book is taken, so nobody buys it twice. Switch it off again if you change your mind. Both are saved right away.
  - Your friend never sees the mark, neither that somebody is getting a book nor who. They can know that this is possible, as they can do the same on your wishlist, but the app never tells them that it has happened.
  - Your own marks have the label "You're getting this". On a book that somebody else is getting, you see their name if you two are friends, and otherwise "Another friend is getting this". Only one friend can get a book, so you can't mark it then.
  - On phones, you can also drag a book to the right to mark it, and to the left to take the mark back.
  - If something can't be saved, for example because somebody else was faster, a red text below the book says so. A book that your friend has removed in the meantime disappears from the list.
  - The mark is gone when your friend removes the book or puts it on their shelf, when your friendship ends, or when you delete your account. Nobody is told about it, so you don't find out by yourself when your friend no longer has the book on their wishlist.

Notes: A wishlist holds up to 200 books. An own link has up to 2000 characters. The title, the author and the ISBN of a book can't be changed on the wishlist, only before you add it or when it is on your shelf. Nobody gets a notification about a wish or about a book that somebody is getting for a friend.

### Recommendations

The button with the open book and the star in the menu bar opens books that could be something for you. It is also there on the shelf of a friend, and always shows your own recommendations.

- **Only new books:** You never see a book that is on your shelf or your wishlist, that you have borrowed or that you have read before, also not in another edition or language, as far as the app can recognize it.
- **Each book:** Shows its cover, title and author, why it is there, and the average rating of the readers at Hardcover as a star with a number. While a cover is loading, a circle turns on it. Without any ratings, the star is left out.
- **Look at a book:** Click a book to see it in the middle of the screen as a closed book. You can turn it and zoom in on it, as described under "Opening a book", but you can't open it, as you don't have it.
  - The summary is on the back. It comes from Google Books, or from Hardcover if Google Books has none, with a link to the book there.
  - **Google Preview** opens the preview pages of Google Books, if there are some. Hardcover has no pages to read.
  - Below it, you see the rating with the number of readers, and the button that puts the book on your wishlist. Another click takes it off again. Once you close a book that you have added, it is gone from the recommendations, and the others move up.
- **For you:** Shows books that are similar to those you have read, and which of your books is the reason. They are spread evenly over the books you have read and liked, as far as Hardcover knows them and has similar ones. Those that are similar to several of your books are preferred.
  - The more stars you gave a book, the earlier the books similar to it come. Books with less than 3 stars don't count, and those without a rating count like those with 3 stars.
  - Of each series, you only see one book, the first one you don't have yet.
  - The books are in the language you have chosen under **Settings**. If there is no edition in this language, you see the other one.
  - Books with a cover come first.
- **From friends:** Shows the top 5 books of your friends. Those that several of them have chosen come first. With fewer than 10 of them, books that your friends gave at least 4 stars follow, but the list doesn't show you these stars. The star with the number is the rating from Hardcover here too.
  - A click opens the book from the shelf of your friend. You can open it and see its quotes, as when you visit them. Here it always has its original cover, or a plain one if there is none, and doesn't shine even if your friend is reading it. If your friend owns it and has not lent it, you can also click **Request to borrow**, see "Borrowing books". A book you have asked for is gone from here once you close it, and can only come back when the request is over or you take it back.
  - If several friends have the book, you see one that you can borrow, if there is one.
  - Without friends, a button leads you to **Friends**.
- **Genres:** A click on one of the 16 genres, such as Fantasy or Thriller, shows popular books of this genre that have good ratings. As under "For you", you see one book of each series, and all are in the language you have chosen.
- **Moods:** Works like "Genres", with 14 moods such as Funny, Dark or Relaxing. The books that readers at Hardcover connect most clearly with this mood come first, not the best known ones, as those have nearly every mood.

Notes: Each section shows 6 books, and **Show more** up to 20. The books under "For you", "Genres" and "Moods" come from Hardcover. If it can't be reached, these sections say so, and **Try again** asks it again. The books of your friends are there anyway, but then they have no rating from Hardcover, and translations of your own books can be among them.

### Borrowing books

You can ask your friends for the books on their shelves and lend them your own ones. A lent book is on both shelves at the same time, until one of you marks it as given back.

- **Ask for a book:** Click **Request to borrow** on the shelf of a friend. One click is enough, and your friend gets a notification.
  - The button is in three places: next to the title and author when you move the mouse over a book, below the closed book after you have taken it off the shelf, and in the menu with the three dots in the list of books.
  - On phones, tap a book once to see the button next to the title.
  - On a keyboard, press Tab once more when a book has a frame to get to its button.
- **Take a request back:** The same button then says **Take back request**. This works until your friend has answered, and the notification disappears from their list.
- **Books without the button:** You can't ask for books that your friend doesn't own or has already lent.
- **Full shelf:** While your own shelf is full, the button is gray and "Your shelf is full." appears in red below it. Requests you sent before stay valid, and you can still take them back. If one of them is accepted, the book still comes to your shelf, which then holds more books than its limit.
- **Answer a request:** If a friend would like to borrow one of your books, you find the request in your notifications.
  - **Lend it** lends the book to this friend right away, and you get your coins for it, see "Coins". If you had marked the book as currently reading, it no longer is. If others have asked for the same book, their requests end, and they get a notification that it was lent to someone else, but not to whom.
  - **Decline** tells your friend that you declined. They can ask you again.
  - If the request is gone in the meantime, for example because your friend took it back, a short red text tells you so.
- **A book you have lent:** It stays in its place on your shelf, but looks faded until it is given back. Next to its title, below the closed book and on its first page, you see who has it, for example "Lent to theo".
  - Your rating, your comment and your quotes stay as they are. You can still move the book and change it with **Edit**.
  - You can't delete it or mark it as not owned. "Edit" tells you who has the book instead of showing the button for deleting.
- **A book you have borrowed:** It appears on your shelf by itself and looks like your other books. In the same places, you see whose book it is, for example "Borrowed from jonas". If your shelf is already open, the book arrives there right away, without reloading the page. If you have a book open or are moving something at that moment, it waits until you are done. The same goes for a book that is given back.
  - You can move, tilt and lay it down like your own books, and the search finds it too.
  - **Edit** only has your own details: if you are currently reading it, on which page, or want to read it, how many times you have read it, your rating and your comment. They start empty, and those of the owner stay on their shelf.
  - You can write quotes and notes in it. The quotes are in the same book, so the owner sees them too, and you see theirs. You can only change and delete your own ones, but the owner can delete all of them. Your notes are only for you.
  - You see the cover that the owner has put on the book, but only the owner can change it.
  - If the owner changes the title, the cover or anything else about the book, you see that too. With another number of pages, the book gets a new place on your shelf.
- **Give a book back:** When the book is back with its owner, one of you clicks **Given back** below the closed book on their own shelf. One click is enough, and the other one gets a notification. This also works when you are no longer friends. On the shelf of the other one, both of you also find it in the list of books, in the menu with the three dots. On phones, the borrower can also drag the row of the book to the left there.
  - For the owner, the book is no longer faded, and friends can ask for it again. Its place, the rating and the comment are as they were.
  - The quotes of the borrower stay in the book of the owner.
- **Keep a book you gave back:** Right after that, the app asks the borrower below the book: "Keep it on your shelf as 'read, but not owned'?" If the owner marked it, you find the question when you open the book on your shelf, or its menu in the list. It waits there until you answer it.
  - **Keep it** makes it a book of your own that is marked as "Not owned", with your rating, your comment, your mark for currently reading it, your quotes and your notes. If you haven't filled in how many times you have read it, it counts as read once, and a mark for currently reading it or wanting to read it goes away. You can change all of it with **Edit**, and later changes by the owner no longer reach it.
  - **Remove it** takes the book off your shelf.
  - An unboxed or own cover stays with its owner. The copy on your shelf has the original cover of the book.
  - Until you answer, the book stays in its place, and you can move it. You can't edit it or write in it, your notes are hidden, and it counts for the limit of your shelf.
  - Your notes stay saved in both cases, and nobody else can see them. They are there again when you borrow the same book once more.
- **Deleted accounts:** If the account of the borrower is deleted, the book is back on the shelf of its owner. If the account of the owner is deleted, the book disappears from the shelf of the borrower. The other one gets a notification with the title of the book, but without a name.
  - A book you have already given back stays, also if you haven't answered the question yet.
- **What others see:** Your friends see that a book is "Lent out" or "Borrowed", but not to whom or from whom. Only the two of you see each other's names, also when you visit each other's shelves. Nobody can ask for a book while it is lent.

Notes: There is no message with a request and no date for giving a book back. An open request ends without a notification when you are no longer friends, when the book is deleted or no longer marked as owned, or when one of the two accounts is deleted. A book that is already lent stays lent when a friendship ends, and both of you keep it on your shelves with the name of the other one until it is given back. You can keep a book and borrow the same one again later. Both are on your shelf then.

### Opening a book

- **Take a book off the shelf:** Click a book. It slides out of the shelf in the angle it has there, moves to the middle of the screen and shows its cover. All other books stay where they are.
  - On phones, the first tap highlights a book and shows its title and author. A second tap on the book or on its title opens it.
  - If a book has the round handle for tilting, a click puts the handle away and opens the book. On phones, the first tap only puts the handle away.
  - The book has the shape of its original cover, so you always see the whole picture without stretching. Only next to a very wide or very slim one, there are stripes in the color of the book. With an unboxed or own cover, all books have the same shape.
  - If its owner, or whoever has borrowed it, is currently reading it, its cover, spine and back shine in purple as on the shelf, however you turn it, and the colors run over all of them as over a single foil. While it is open, only the cover around the pages shines, so that you can read them as always.
  - If the picture is small, the closed book is smaller too, so that the cover doesn't get blurry. The open book is as large as any other. On small phones, or when you hold the phone sideways, its pages can be wider than the cover, so that there is enough room to read.
  - While the picture is loading, a circle turns on the book above "Loading cover…". This can take a few seconds.
  - Without a picture of the cover, you see a plain cover in the color of the book with its title and author.
- **Pull out the bookmark:** If you are reading the book, pull its bookmark up with the mouse or a finger, or click it, while the book is closed or open. The whole bookmark comes out of the pages and flies in front of the book into a window, which shows it with your page. Every bookmark has its own place for the number in its picture, such as the full moon, a lily pad or the sign above the door of the toadstool house. There, you can change the page, and see how much of the book you have read. When you close the window, it flies back and slides into the pages again. If you pull it only a little, it slides back at once.
  - Beside it, or below it on phones, you choose the bookmark for this book from all you have, if you have more than one. The other books keep theirs.
  - Everybody has the bookmark "Classic". You win ten more on the wheel of fortune, see "Wheel of Fortune". Which one a new book gets is up to you under **Settings**.
  - In the books of your friends, you see their bookmark, but can't pull it out.
- **Turn it around:** Drag the closed book with the mouse or a finger to turn it in every direction and see its spine, its back and its pages. When you let go, it keeps spinning for a moment. On a keyboard, the arrow keys turn it.
- **Zoom in on it:** Turn the mouse wheel or use two fingers on a trackpad to see the closed book from close up, up to four times as large. On phones, you pinch with two fingers, and move both to see another part. The place under the mouse or between your fingers stays where it is. On a keyboard, + and - zoom, and 0 shows the whole book again. You can still turn the book while you are zoomed in. The open book doesn't zoom.
- **Summary:** If Google Books has a summary of the book, it is on the back of the book, with the Google logo and a link to the book at Google Books. Without a summary, the back only has the color of the book. On an unboxed cover, the summary is on a label in the middle of the pattern. On an own cover, it is at the top, right on the design and in the font of the cover.
  - If the summary is too long, its letters get smaller first. If it still doesn't fit, it ends with "…", and you can read the rest behind the link.
  - If your edition has no summary, the one of another edition with the same title and author is shown. The link then leads to that edition.
  - On a keyboard, press Tab to reach the link. The book turns to its back by itself.
- **Look inside:** Some books have the button **Google Preview** below the closed book. It opens the preview pages of Google Books in a window inside the app. The X, the Esc key or a click beside the window closes it.
  - On phones, you pinch with two fingers to zoom, and move one finger to see another part. The place between your fingers stays where it is. When you let go, the page takes the nearest size that Google offers, so it can jump a little.
  - If your edition has no preview, the one of another edition with the same title and author opens. Its pages can look different from your book.
  - Without the button, Google Books has no preview that the app may show.
- **Open it:** Click or tap the closed book, or press Enter. If you have turned it or zoomed in, it first goes back to its whole cover.
- **First page:** It shows the title, the author, the rating and your comment, or your friend's comment in one of their books. Below them, you see if you have read the book and how many times, "Want to read" if it is marked that way, and "Owned" or "Not owned". While the book is lent or borrowed, it says that instead of "Owned" or "Not owned". The ISBN is at the bottom. What you haven't filled in is left out.
  - Long texts get a little smaller so that everything fits, and you never have to scroll. If that is not enough, for example with a very long comment in a small book, you see the beginning of the comment, and **Read more** shows all of it.
- **Ratings of your friends:** As soon as somebody else has rated the book too, the first page shows the average of all ratings instead of your own stars, with the numbers next to it, for example "4.2 from 6 ratings". With 4.2, four stars are full and the fifth is filled to 20%. Click the line to see who gave how many stars.
  - Only your own rating and those of your friends count, also in the books of a friend. So two people can see different numbers for the same book.
  - All editions with the same title and author count as the same book, whatever their ISBN is and also without one. Upper and lower case, accents and an ending such as ": A Novel" don't matter.
  - Everybody counts once. If somebody has rated several editions, the one you have opened counts if it is on their shelf, and otherwise the one they added last. Their own books come before those they have borrowed.
  - If yours is the only rating, you just see your own stars, and in a friend's book those of your friend. Without any rating, there are no stars.
- **Favorite quotes:** They follow the first page. **Add a quote** opens a small window for the text and the page number it comes from. This also works for books you don't own or have borrowed.
  - On phones, a short tip below the field of a new quote says how to scan it from the page. iPhones and iPads (iOS 15.4 or later) and Google's keyboard on Android can read printed text with the camera and type it into the field. The tip is on all iPhones, iPads and Android phones, as shelved can't know which version or keyboard you have.
  - Each quote shows who added it and its page number. They are sorted by page number, and quotes from the same page are in the order they were added.
  - The pencil changes a quote, and the trash can deletes it after the app has asked you once more. In your own books, you can also delete the quotes of somebody who has borrowed them. If the account of a writer is deleted, their quotes in the books of others stay without a name, and their likes disappear.
- **Like a quote:** Click the heart below a quote, on your own shelf or on the one of a friend. A second click takes your like back. The number next to the heart shows how many like it, and a click on it shows who.
  - On phones, you can also tap the quote twice quickly. This never takes a like back.
  - You see the likes on your own quotes, but can't like them yourself.
- **My notes:** They follow the quotes and work the same way, with **Add a note**. Only you can see your notes, so the books of your friends don't have this part. What happens to your notes in a borrowed book is described under "Borrowing books".
- **New pages:** Each page holds as many quotes or notes as fit. If you add more, the book gets new pages by itself, and the notes move back.
  - After saving, the book turns to the page with the new or changed quote or note. After deleting, it stays where you are.
  - If you turn your phone or change the size of the window, the pages are filled again, and the quote or note you were reading stays open.
  - If a very long text doesn't fit on a page, for example on a phone held sideways, its letters get a little smaller. If that is not enough, you can scroll the page.
- **Turn the pages:** Click the arrow on the edge of a page, drag the page with the mouse, or use the left and right arrow keys. You hear a page of a real book being turned.
  - Computers show two pages side by side, phones one at a time. There, you swipe or tap the edge. The page follows your mouse or finger, with its shadow below it, and falls back if you let go too early.
  - Turning back from the first page, by dragging or with the left arrow key, closes the cover.
- **Put it back:** The X at the top right, a click next to the book or the Esc key brings the book back to exactly the same place on your shelf, also while it is still moving.
- **Edit a book:** On your own shelf, the button **Edit** below the closed book opens the same fields as for adding a book. "Save" changes the book, which stays in front of you and shows what is new. For a borrowed book, there are only your own details.
  - If you enter another ISBN, the app looks for the cover again, and the color of the book changes with it. Otherwise both stay as they are.
  - With more pages, the book gets thicker. It stays at its place, and the books next to it slide aside. Books that lie on it move up. If only your decorations leave no room for that, the app asks you to put one away first.
- **Change cover:** On your own shelf, this button below the closed book shows the original cover of the book and all covers you have unboxed or made that are on no book right now. The original one has a purple frame while the book wears it. Click a cover to put it on the book, which then turns around once to show it. This is free and works as often as you like.
  - The title and the author are on a label on the front. On the spine, the title is right on the design.
  - Each cover is on one book at a time. To use it for another book, first give the book it is on its original cover back, or a different one. Then it is in the list again.
  - **Unbox cover** gets you a random one, see "Shop". Then you choose between "Put it on the book" and "Keep for later".
  - **Create cover** lets you make one yourself, see "Creating a cover".
  - The button is missing for books you have borrowed, and until you have answered whether you keep a book you gave back.
- **Delete a book:** "Delete book" is at the bottom of the same fields, and in the menu with the three dots in the list of your books. The app asks you once more before the book is gone for good. What lay or leaned on it falls down. While a book is lent, you can't delete it. An unboxed or own cover on it stays among your covers.
- **Google Books:** If something about the book comes from Google Books, the link to it is below the closed book and on the first page.

Notes: A quote or a note has up to 500 characters and needs a page number from 1 to 9999. Each book holds up to 200 quotes and 200 of your notes. If they can't be loaded, the page after the first one says so, and **Try again** loads them again. If Google Books can't be reached or its daily limit is used up, the back stays empty and the button for the preview is missing. Both are there again when you open the book later. The sound can't be turned off in the app. If your device is set to show less motion, the book opens and closes without animations.

### Creating a cover

You can make a cover yourself, on computers and phones. "Create cover" is in the window "Change cover" of each of your books. It costs 2,500 coins, which you only pay at the end. The button is gray while you don't have enough coins.

- **The page:** The cover lies flat in front of you: back, spine and front, as thick as your book. You start with the back, as it is the furthest to the left. The buttons above the cover switch between the three parts, or just click a part. Phones show one part at a time, and have no bar with the logo and your coins here, so that there is more room.
- **Zoom in on it:** On phones, pinch with two fingers to see the cover from close up, up to six times as large, for example to place something on the narrow spine. The place between your fingers stays where it is. Move the cover with two fingers, or with one where no shape or title is. Pinch the other way to see the whole part again.
- **Colors:** Each part has its own color. Choose one of 24, or mix any other with the round button at the end.
- **Shapes:** There are 50, such as a heart, flowers, a cat and an open book. Each part has room for 5. Click a shape to add it, and drag it to where you want it.
  - The round button with the arrows makes it larger or smaller and turns it, and the one with the X removes it. Next to the cover, you can also change its size, its angle and its colors, and bring it to the front.
- **Title:** The title and the author are on a label on the front. Drag it to another place, or make it larger or smaller. It always stays completely on the cover. The title on the spine and the summary on the back get their places by themselves. Both are right on the design, without a label. The color of the title on the spine changes with the colors and shapes behind it, so that you can always read it.
  - A long title gets smaller letters. If the summary is still too long then, it ends with "…".
- **Font:** One of 14 fonts for all texts on the cover.
- **Undo and redo:** The round arrow to the left takes back your last changes, one after the other. The one next to it brings them back, until you change something else. "Start empty", a trash can on phones, removes everything, which you can also take back.
- **Keyboard:** Go to the cover with Tab. Enter picks the next shape or the title, the arrow keys move it, faster with Shift, Delete removes a shape, and Esc lets go.
- **Make this cover:** The button is gray while you don't have enough coins. Then you watch your book being made.
- **The animation:** It takes about 8 seconds and has sounds. The three boards are cut, rolled with color and stamped with your design. Then cloth joins them, the pages are glued in, and the cover closes. "Skip" or Esc shows the finished book at once.
- **The finished book:** Drag it to turn it. Then choose between "Put it on the book" and "Keep for later", or watch the animation again. Esc also keeps the cover for later.
  - Like an unboxed cover, it can go on any of your books for free, one at a time. It shows the title, author and summary of the book it is on.
- **Go back:** The arrow at the top left leads back without a new cover. Your design stays in this browser until you make the cover, so you can go on another time.

Notes: A finished cover can't be changed any more. If your device is set to show less motion, you see the finished book at once. If your browser can't show the animation, a small window shows your new cover instead, with the same choice. If the connection breaks while you make it, look at your coins before you try again: if they are gone, the new cover is already in "Change cover".

### Coins

You earn coins for what you do with your books. Every new account starts with 1,000 coins.

| What you do | Coins |
| --- | --- |
| Add a book to your shelf | 500 |
| Read a book for the first time | 1,000 |
| Rate a book | 300 |
| Add a quote | 200 for each quote |
| Lend a book to a friend | 500 |
| Reach your goal for pages per day | 100, once a day |
| Reach your goal for books per year | 100, once a year |
| Win a quote off | 1,000, or 500 for a tie, once a day with each friend |
| Guess all 6 quotes of a quote off | 500 more |
| Spin the wheel of fortune | up to 7,500, or 10,000 once you have all bookmarks |

- **Your balance:** The coin in the menu bar, to the left of the round buttons, shows how many coins you have, on every shelf you visit. On phones, it is a round button without the number, which is at the top of the shop instead. When you earn some, they fly from where you clicked to this coin, which glows and wiggles while they land, and on computers, the number counts them. If the button you clicked is gone or has moved by then, they start in the middle of the screen. If your device is set to reduce motion, the new number is there right away and the coin only glows.
- **Add a book:** Every new book on your shelf counts, whether you own it or not, and also one that you move there from your wishlist. A book on your wishlist earns nothing yet.
- **Read a book:** You get the coins when "Times read" goes from 0 to 1 or more with **Edit**. A book you had already read when you added it only earns the coins for adding, also if you read it again later.
- **Rate a book:** Your first rating counts, also when you give it while you add the book. Another rating later earns nothing.
- **Add quotes:** Every quote earns coins, without a limit. Notes, comments and likes don't.
- **Lend a book:** You get the coins as soon as you click **Lend it** in your notifications, and nothing more when the book is given back. Each of your books earns them once with each friend.
- **Borrowed books:** You earn coins for reading and rating them and for quotes in them, but not for getting them on your shelf. If you haven't filled in how many times you have read the book, **Keep it** also counts as reading it.
- **Only once per book:** Each book earns the coins for adding, reading and rating it only once. The app remembers this, so you get nothing more if you delete a book and add it again, change its title or add another edition with the same title and author.
- **Reach a goal:** You set your goals yourself, see "Tasks".
- **Play a quote off:** You get the coins when you see the result for the first time, see "Quote Offs".

Notes: What you can spend your coins on is described under "Shop". You keep your coins when you delete a book or a quote or take a rating back. Books that were on your shelf before there were coins count as added, and what you had already read or rated counts too, so you earn nothing for that any more. Nobody else sees how many coins you have.

### Shop

Click your coins in the menu bar to open the shop. It is there on every shelf you visit, on computers and phones. Your balance is at the top of it.

| What you can buy | Coins |
| --- | --- |
| Wheel spin | 3,000 |
| Random cover | 1,000 |
| Shelf top extension | 1,500 |
| Shelf side extension | 3,000 |
| Dark wooden shelf | 2,000 |
| Plastic shelf | 3,000 |
| Candle | 1,000 |
| Hourglass | 1,500 |
| Plant pot | 2,000 |
| Cactus | 2,000 |
| Table clock | 2,500 |
| Lava lamp | 3,000 |
| Globe | 3,500 |
| Gramophone | 5,000 |
| R.I.P. | 8,000 |
| Wiener dog | 10,000 |

- **Categories:** The wheel of fortune is at the top, and the random cover is below it. The extras follow, which are the two shelf extensions, then the shelves, and then the decorations with the Wiener dog. Each category starts with the lowest price. Only the oak shelf comes before all other shelves, as everybody has it from the start.
- **Buy something:** The price is the button. It is gray while you don't have enough coins. The app doesn't ask once more.
- **Random cover:** A box drops in. Click or tap it to open it, and drag the book with your new cover out of it. On a keyboard, press Enter for both.
  - You only pay when you open the box. If you close the window before, you keep your coins. If you spend them somewhere else in the meantime, the box is gray until you have enough again.
  - There are 6,048 different covers. You never get the same one twice, and the card in the shop shows how many you have already.
  - Afterwards, "Unbox another" brings the next box, and "Done" closes the window. How you put a cover on a book is described under "Opening a book".
  - You can also make a cover yourself for 2,500 coins, but not in the shop. See "Creating a cover".
- **Wheel of Fortune:** The card at the top says whether a spin is waiting. Then **Spin** closes the shop and opens the wheel, which costs nothing.
  - Without a spin, it shows how long it takes until the next free one, and the button buys a spin. The wheel opens right away with it. You keep it until you use it, like a respin.
- **Shelf side extension:** Your shelf gets longer on the right, with room for 25 more books, and the view shows the whole shelf with it. You can buy as many as you like, and put empty ones away again. All books stay where they are.
- **Shelf top extension:** A small shelf goes on top of yours, with one row for 10 more books. It is as long as a side extension, or half of the first part. You can buy as many as you like of these too.
  - They stand next to each other from left to right. When the row is full, the next one starts a new row on top of it.
  - Each one stays where it is with everything in it. If you buy a side extension later, the next small shelf fills the space above it first.
  - Books and decorations go there like everywhere else on the shelf.
- **Put an extension away:** The card shows how many extensions of this kind are on your shelf and how many you have put away, for example "2 placed, 1 put away". **Put away** takes an empty one off your shelf, and the shop stays open. It still belongs to you, and **Place it** puts it back for free. You get no coins for it.
  - An extension is empty when no book and no decoration is in it. Books you have lent or borrowed count too.
  - Side extensions go one after the other from the right end, and only when no top extension stands above.
  - A top extension goes from the right end of its row, and only when no other one stands on it. If several are empty, the one in the highest row goes first.
  - If none can go right now, the button is gray, and a short text on the card says what to do first. On a friend's shelf, this text may only appear after you click the button.
  - Everything else stays where it is. Only the dog bed moves to the left if it stood in front of a side extension that is gone.
- **More space:** With both extensions, books that had no place on a full shelf, for example borrowed ones, get one.
- **Dark wooden shelf and Plastic shelf:** You buy each of them once, and your shelf changes right away. Your books and extensions stay as they are.
  - **Use** below a shelf you own changes to it for free, as often as you like. "In use" marks the current one. The oak shelf is there too once you own another one.
- **Shelf color:** The plastic shelf can have any color. You choose it right after buying the shelf, and later with **Change color** in the shop.
  - Take one of the eight ready colors, or mix your own with the slider and the field above it. The shelf shows it at once.
  - "Done" saves the color. The X or the Esc key brings the old one back.
  - On phones, the panel is below the shelf, or next to it when you hold the phone sideways.
  - On a keyboard, press Tab to get to the field and the slider, and change them with the arrow keys.
- **Decorations:** These are the candle, the hourglass, the plant pot, the cactus, the table clock, the lava lamp, the globe, the gramophone and R.I.P., a glass terrarium with three snails. You can buy as many as you like of each. The new one stands in the widest gap on your shelf, the view shows the whole shelf, and you drag it to where you want it. See "Your shelf".
  - If there is no gap that is wide enough, it is yours, but put away at first.
  - The card shows how many are on your shelf and how many you have put away, for example "1 placed, 1 put away". **Place it** puts one of them back on your shelf for free. **Put away** takes the one you bought last off your shelf, and the shop stays open.
  - The flame of the candle flickers, and the wax in the lava lamp slowly rises and sinks. If your device is set to reduce motion, they stand still. The table clock always shows ten past ten.
- **Wiener dog:** It comes with its own bed, which stands on the floor in front of your shelf right away. How you pet the dog, name it and move its bed is described under "Your shelf".
  - Each shelf can have one dog. The card says "Placed" while it is there, and **Put away** takes the dog and its bed off your shelf. **Place it** brings them back for free, to the same place as before.

Notes: You can't give anything you bought back for coins or give it to somebody else. You can only put extensions, decorations and the dog away and place them again for free. If the connection breaks while you open a box, look at **Change cover** before you try again: if the coins are gone, the new cover is there. The same goes for a shelf extension: look at your coins and the number next to "Your shelf" first. A decoration is put away then, and you find it in the shop. You never pay twice for the dog or for a kind of shelf. The box has sounds. If your device is set to reduce motion, you see the new cover at once.

### Wheel of Fortune

On computers, the round button with the wheel in the menu bar opens the wheel of fortune. On phones, you open it with the card at the top of the shop, see "Shop". Both are there on every shelf you visit.

- **Spin:** Click the wheel to spin it, or press Enter or the space bar. The number in its middle shows how many spins you have left. Without one, the wheel is gray.
- **Free spin:** You have one free spin a day. It comes back at midnight in the time zone of your device, and until then a countdown at the top shows how long that takes.
  - It is always used before the spins you have won.
  - A free spin that you don't use is not added to the one of the next day.
- **Prizes:** Each field is as wide as its chance.

| Prize | Chance |
| --- | --- |
| 500 coins | 39.9 % |
| Nothing | 30.5 % |
| 2,500 coins | 11.6 % |
| 5,000 coins | 7.2 % |
| 7,500 coins | 3.9 % |
| 3 respins | 3.9 % |
| Exclusive | 2.9 % |

- **Exclusive:** This narrow, shimmering field is the rarest one. It brings one of ten bookmarks that you can't get anywhere else: Phoenix, Moonlight, Koi Pond, Raven, Dragon, Cherry Blossom, Northern Lights, Clockwork, Toadstool House and Wiener Dog. You never win the same one twice, and once you have all ten, the field brings 10,000 coins instead.
  - The bookmark button at the top shows all of them, also those you haven't won yet. There, you can also choose your usual bookmark, as under **Settings**.
- **Coins:** Won coins fly from the wheel up to the coin next to your balance, which glows and wiggles while they land. On computers, the number counts them.
- **Respins:** They are more spins on the same wheel. You keep them until you use them. When none is left, you can also buy a spin, see "Shop".
- **The button:** It has a purple border and its wheel turns a little now and then while a free spin or a respin is waiting. On phones, the button with the coin has this border.
- **Close the wheel:** The X, the Esc key or a click beside it closes it, but not while it is turning. While coins are still flying, you can close it already.
- **Sideways:** If you hold your phone sideways, the wheel is next to the text instead of above it.

Notes: The prize is saved as soon as you spin. If you leave the page while the wheel is turning, you still get it. If you travel to another time zone, there is still only one free spin for each day of the calendar, so the countdown can be longer than a day. The wheel has sounds. If your device is set to reduce motion, you see the result at once.

### Tasks

"Tasks" is the first entry in the menu of the profile button. There you set goals for yourself, and each one brings 100 coins when you reach it.

- **Set a goal:** Enter a number from 1 to 999 and click **Set goal**. **Change** and **Remove** are below it afterwards. Without a goal, a task rests.
- **Pages per day:** The app counts the pages when you change the page of a book you are reading, and shows how far you are, for example "12 of 30 pages today". You get the coins together with the last page. The task is open again at midnight in the time zone of your device.
  - The page you start at doesn't count, and if you go back a few pages because of a typing error, they are taken off again.
  - For everything else you read, for example a book that isn't on your shelf, click **Done** when you have read enough.
- **Books per year:** The app counts these itself and shows how far you are, for example "3 of 12 books". You get the coins together with the last book, or right away if you set a goal that you have already reached. On January 1, it starts again at 0 with the same goal.
  - A book counts when you raise its "Times read" on your shelf, also for a borrowed book and with **Keep it**. Each book counts once a year, also if you read it several times or have another edition of it.
  - Books that you add as already read don't count.
  - If you set "Times read" back to what it was before, the book no longer counts. A book that you delete or give back still does.
  - Books are also counted while you have no goal.

Notes: Each task pays only once a day or once a year, also if you change the goal or remove it and set it again. A goal for the year that you have reached stays reached until the end of the year. If you travel to another time zone, there are still only 100 coins for each day of the calendar. Nobody else sees your tasks.

### Quote Offs

In a quote off, you and a friend guess from which books the same 6 quotes are. "Quote Offs" is in the menu of the profile button, right below "Tasks". It has two tabs, "Play" and "Leaderboard". The "i" next to the title explains the game.

- **Challenge a friend:** "Play" shows all of your friends, and you can search for a part of a name. Click **Challenge**, and you play first: the first quote is there at once, and its time begins. You can play against any number of friends at the same time, but there is only one open round with each of them.
  - The app picks 3 quotes from your shelf and 3 from the one of your friend, also from borrowed books and no matter who wrote them down. Quotes that you two haven't played yet come first, then those from different books. Quotes with the title of their book in them and those with more than 250 characters are only used when there are not enough others.
  - The button is gray if there are too few quotes, and a short text says how many are missing. Each shelf needs 3, and together they need 6 different ones.
- **Guess the book:** You only see the quote, and below it all books from both shelves from A to Z. Scroll to the right one or search for its title or author, and click it. If only one book is left in the search, the Enter key chooses it too.
  - You see at once if you were right, and which book it is. An answer can't be changed. **Next quote** goes on.
  - You have 30 seconds for each quote. After that, it counts as wrong. The time goes on when you close the game or load the page again, so a click beside the window doesn't close it while a quote is open. Between two quotes, you can take a break as long as you like, and **Continue** leads back to the round.
- **Get an invitation:** When your friend has finished all 6 quotes of a challenge, you get a notification. **Accept** starts the round with the same quotes and books at once, so its first quote is already running, and **Decline** deletes the answers of your friend, who gets a notification. Both buttons are also in "Play". You only learn how well your friend did when you have played too.
- **Time to answer:** A challenge that isn't finished and an invitation without an answer disappear after 5 days. After you have accepted, you have 1 day to play. Then missing answers count as wrong.
- **Win coins:** Whoever has more right answers gets 1,000 coins, and the other one nothing. With a tie, both get 500. For 6 of 6, there are 500 more. Each of you can earn coins once a day with the same friend. A round that you lose doesn't count for that, so you can still win your coins in the next one.
- **See the result:** It shows both scores, your coins, and each quote with its book and what both of you answered. Quotes that you got right have a green border. The green and red dots below the scores stand for the 6 quotes, and a click on one leads to its quote.
  - You get your coins when you see the result for the first time. The challenger gets a notification with it, and until you have seen it, **See result** is also in "Play". **Last round** shows it again later.
- **Leaderboard:** It shows you and your friends with their wins and their win rate. Most wins come first, and with the same number the higher win rate. A tie counts as played, but not as won.
  - Click somebody to see their wins, losses and ties, in all and against each person you know. Rounds against people who are not your friends count too, but the app doesn't say who they are.

Notes: A round has copies of its quotes and books, so nothing changes in it when somebody edits or deletes them. A challenge can't be taken back. An open round ends without coins when you are no longer friends or one of the accounts is deleted. Coins from a finished round whose result you haven't seen yet are paid then. Finished rounds stay in the leaderboard. The day for the coins begins at midnight where the challenger is.

### Friends and notifications

"Friends" and "Notifications" are in the menu of the profile button.

- **Your friend code:** Every user has a code like `K7M4-2QXP`, which you find in "Friends". Send it to somebody who should add you as a friend.
  - The round button with the two squares copies it. If your browser doesn't allow that, the code is selected, so that you can copy it yourself.
  - The round button with the two arrows gives you a new code. The old one stops working at once. Requests that were already sent and your friends stay.
- **Add a friend:** Enter the code of the other person in "Friends" and click the round purple button. This sends a friend request, and you are friends as soon as it is accepted.
  - Upper and lower case, spaces and the hyphen don't matter. The characters 0, O, 1, I and L are never in a code, as they look alike.
  - If the other person has already sent you a request, you are friends at once.
  - If something is wrong with the code, a short red text below the field tells you.
- **Answer a friend request:** It is in your notifications, with the buttons **Accept** and **Decline**. If you accept it, the other person gets a notification. If you decline it, nobody is told, and the other person can ask you again.
- **List of friends:** "Friends" shows the profile picture and username of all your friends, sorted from A to Z. A click anywhere on the card of a friend opens their shelf.
- **Search your friends:** Type a part of a name into the search field above the list. Upper and lower case and accents don't matter. The X in the field or the Esc key ends the search.
- **Remove a friend:** Click the small X next to the name. The app asks you once more. Your friend is not told, and you disappear from their list too. From then on, you can't open each other's shelves and wishlists, open requests for each other's books and an open quote off end, and books you were getting for each other are no longer marked.
- **Notifications:** You get one when somebody would like to be your friend or accepted your friend request, when a friend would like to borrow one of your books, when your own request for a book was accepted or declined or the book was lent to someone else, when the other one marked a lent book as given back, when a lent book is back or gone because an account was deleted, when a friend challenges you to a quote off, and when your own challenge was declined, not answered in time or is over. The newest ones are at the top.
  - The yellow number of new ones is at the profile button, next to "Notifications" in the menu and in the title of the list. While the app is open, new ones appear within a second or two without reloading the page, also in the open list.
  - When you open the list, the number at the profile button disappears. In the list, new notifications have a yellow "New" label until you close it.

Notes: You get no notification when somebody likes one of your quotes. After 10 wrong friend codes, you have to wait for 15 minutes. Wrong codes count for 15 minutes, and a restart of the app clears them. The list keeps your latest 100 notifications, and requests you haven't answered always stay.

### Data

- **Accounts:** The database contains your username and your password. The password is saved as a hash, which nobody can turn back into the password. No email address is saved.
- **Profile pictures:** Only the small square version is saved in the database, 256 pixels wide and high. The file you upload is not kept, and everything hidden in it, such as the place where a photo was taken, is removed. Your browser keeps pictures it has already loaded.
- **Books:** The database contains the details of your books, your own details about them, the color, height, place and angle on the shelf, and when you added them. Of a cover, only its address and its size in pixels are saved, not the picture. Your friends can see your books with your rating, your comment, whether you own them, whether you are currently reading them or want to read them, and how many times you have read them. Your rating also counts in the average that your friends see in the same book, wherever they open it, and they see it there with your username and profile picture. Nobody else can see any of this or learns that you rated a book. A book that you delete is removed from the database at once, except for what is described under "Coins", "Tasks" and "Reading dates" below, and all of them are deleted together with your account.
- **Wishlist:** The database contains the details of the books on your wishlist, the address and the size of the cover, the color the book will get on your shelf, and the links you have set yourself. Your friends see the title, author, number of pages, cover and links of each book. Nobody else can see your wishlist. If a friend is getting a book for you, the database also contains who it is. Your other friends see that somebody is getting it, with the username only if they are friends with this person too. You can't see any of it: the app never sends it to your browser. It is deleted when your friend takes it back, when your friendship ends, when the account of your friend is deleted, and together with the book. A book that you remove is deleted from the database at once, and all of them are deleted together with your account.
  - The app sends nothing to Amazon or Thalia itself. Only when you click one of the links, your browser opens the shop, which then sees your internet address and which book you look for, as with any website you visit.
- **Recommendations:** The database only contains the language you have chosen for them. To find similar books and to recognize translations, the app sends the titles, authors and ISBNs of your books, and of the favorite books of your friends, to Hardcover, and the genre or mood you click on. It also sends the ISBNs of recommended books without a good cover at Hardcover to Open Library, and to Google Books if there is none either. When you click a recommended book that is not on the shelf of a friend, or a book on the wishlist of a friend, the app looks for its cover, summary and preview as described under "Book search" and "Summary and preview", and if Google Books has no summary, it sends the title, the author and the ISBN to Hardcover. Usernames and internet addresses are not sent along. The app remembers the answers for a day, but only in its memory and not in the database. So that you only see new books, the app compares them with your shelf, your wishlist and the books you have earned coins for by reading them. Your friends see their own recommendations, where your top 5 books and those you gave at least 4 stars can be, with your username.
- **Quotes and notes:** The database contains their text and page number, the book they belong to and who wrote them. Your notes are only ever sent to you. Everybody who can open a book sees its quotes with the username and profile picture of who wrote them. These are the owner of the book and their friends, and while it is lent also the borrower and their friends. When you give a borrowed book back, your quotes and notes stay saved in the book of the owner, where nobody sees your notes, and the copy on your shelf gets its own ones. When you delete a quote, a note or the whole book, they are removed from the database at once. Your account takes all your notes and the quotes in your own books with it. Your quotes in the books of others stay there without your name.
- **Likes:** The database contains who likes which quote. Everybody who can open the book sees the usernames and profile pictures of all who like a quote, also of people they are not friends with. A like that you take back is deleted at once, and all of them are deleted together with the quote or your account.
- **Friends and notifications:** The database contains your friend code, who your friends are, the open friend requests and your notifications. Whoever enters your code sees your username, and your friends and everybody you sent a request to also see your profile picture. Your code is only shown to you. A declined request and a removed friend are deleted from the database at once, and all of it is deleted together with your account.
- **Borrowing:** The database contains the open requests for books, who has borrowed which book, and the borrower's own rating, comment, number of times read, whether they are currently reading it or want to read it, and place on the shelf for it. When a book is given back, this entry is deleted. The borrower then has a copy of the book with their own details, and until they have answered whether they keep it, the database knows which book it was. Only the owner of a book sees who has asked for it. Friends who visit one of the two shelves see that a book is lent or borrowed, but the app doesn't send them the name of the other person. The friends of the borrower see the book there with the details and rating of the borrower, not with those of the owner. A request that is taken back or answered is deleted at once. The notifications about it keep the title of the book, also when the book itself is deleted later. All of it is deleted together with your account. Only the notification that a book is back or gone for this reason stays with the other person, with the title and without your name.
- **Top 5 books:** The database contains which books you have chosen and their order. Only you and your friends can see them. They are deleted together with the book or your account.
- **Unboxed and own covers:** The database contains which covers you have unboxed, the colors, shapes and font of those you have made, and which book each of them is on. Everybody who can see the book sees its cover, but nobody else sees the others. A cover stays when you delete the book it is on, and all of them are deleted together with your account.
- **Your shelf:** The database contains how many extensions your shelf has at the side and in each row on top, how many you have put away, which kinds of shelves you own, which one you use, the color of the plastic shelf, your decorations with their places, and whether you have a dog, its name, where its bed is and if it is put away. What the dog does and who pets it is not saved. Your friends see your shelf as it is, but not what else you own or have put away. All of it is deleted together with your account.
- **Coins:** The database contains how many coins you have, but not what you have spent them on. It also remembers the title, author and ISBN of each book that you have added, read, rated or lent, and to which friend you lent it, so that a book earns its coins only once. This stays when you delete the book. Nobody else can see any of it. What belongs to a friend is deleted together with their account, and all of it together with yours.
- **Wheel of fortune:** The database contains the day of your last free spin and how many respins you have left. Your prizes are only saved as coins, respins and bookmarks, not one by one. Your browser sends the name of its time zone, such as "Europe/Berlin", so that the app knows when it is midnight for you. The time zone itself is not saved. Nobody else can see any of this, and it is deleted together with your account.
- **Tasks:** The database contains your goals and the day you last reached each of them. For the goal of the year, it also remembers the title, author and ISBN of each book you have read, in which year, and how many times you had read it before. This stays when you delete the book. Your browser sends the name of its time zone with your tasks and when you add, change or keep a book, so that the app knows which day and year it is for you. The time zone itself is not saved. Nobody else can see any of this, and it is deleted together with your account.
- **Page and bookmarks:** The database contains the page you are on in each book you are reading, also in a borrowed one, the bookmark you have chosen for it, your usual bookmark and those you have won. For your goal, it also contains how many pages you have read on which day in which book. This stays when you delete the book. Your friends get your bookmark and roughly how far you are, but never the page. All of it is deleted together with your account.
- **Reading dates:** The database contains on which day you started a book and on which day you finished it, each time you read it, together with its title, author and ISBN and how many times you had read it before. A book is started when you mark it as currently reading, and finished when you raise how many times you have read it, or when you keep a borrowed book that then counts as read. If you take the mark away again on the same day, the start is deleted, and if you lower the number again, the finish is. Books you had already read when you added them have no dates. The dates are not shown anywhere yet. They stay when you delete the book. Your browser sends the name of its time zone when you add, change or keep a book, so that the app knows which day it is for you. The time zone itself is not saved. Nobody else can see any of this, and it is deleted together with your account.
- **Quote offs:** The database contains each round with its two players, copies of its quotes, the books to choose from, the answers, the scores, the coins, who has seen the result, and the name of the time zone of the challenger. After a round, only the books of its result are kept. Of a declined or expired round, only its quotes stay, so that they don't come again soon. Only the two players see a round. Your friends see your wins, losses and ties, in all and against people they know too. When you delete your account, your open rounds are deleted. Finished ones stay in the leaderboard of the other player, but only with the scores and without your name, the quotes and the books.
- **Book search:** The app sends what you search for to Google Books and to the German National Library. It remembers the answers for an hour, but only in its memory and not in the database. For covers, also of the books it has found and of those for the wishlist, it sends the ISBN to Hardcover. If there is no good cover, it sends the ISBN to Open Library, and then the ISBN or the number of the book at Google to Google Books. Your username and your internet address are not sent along.
- **Summary and preview:** When you take a book off the shelf, the app sends its number at Google or its ISBN to Google Books, and also its title and the last name of its author if something is missing. Your username and your internet address are not sent along. The app remembers the answers for six hours, but only in its memory and not in the database.
  - Only when you click "Google Preview", your browser connects to Google itself and loads Google's viewer. Google then sees your internet address and which book you look at, as with any website you visit. The viewer runs in a separate frame, where it can't reach your shelf or your login.
- **Camera:** Your browser reads the barcode itself, with a program (https://www.npmjs.com/package/barcode-detector) that is part of the app and not an outside service. The picture is never sent or saved, only the ISBN is searched for as if you had typed it in. The scanner for quotes that a tip mentions belongs to your phone or keyboard, not to shelved, which only gets the text.
- **Covers:** Your browser loads the pictures straight from Hardcover, Open Library and Google Books, so these services see your internet address then, as with any website you visit. Open Library passes this on to the Internet Archive (https://archive.org), where its covers are stored.
- **Cover you are working on:** Until you make the cover, it is only saved in your browser, separately for each user. Nobody else sees it. Afterwards your browser forgets it.
- **Logins:** Your browser keeps a cookie that is only used for your login. The database knows how long it is valid.
- **Reset links:** The database only holds a hash of each link, which nobody can turn back into the link, and how long it is valid. It is deleted when the link is used, replaced or too old.
- **Internet addresses:** The address you sign up from is saved for about an hour, only for the limit of new accounts and without a link to your account. The limits for wrong passwords and wrong friend codes save nothing in the database.
- Locally, the database is kept in a Docker volume on your computer. It stays there when you stop the app, until you run `make db-reset`.

Notes: When the app starts, it waits for the database first. Until then, the page says that shelved can't be reached, and opens by itself as soon as it can.

## Setup

1. Install the tools and get the keys you need:
   - Docker with Docker Compose: https://docs.docker.com/engine/install/
   - `make`, on Ubuntu with `sudo apt install make`
   - A Google Books API key: create a project at https://console.cloud.google.com/projectcreate, enable the Books API at https://console.cloud.google.com/apis/library/books.googleapis.com and create an API key at https://console.cloud.google.com/apis/credentials. Under "API restrictions", allow only the Books API.
   - A Hardcover token: sign up at https://hardcover.app, the free plan is enough. Create a key at https://hardcover.app/account/api/keys/new with only the permission `read:catalog`, and copy it right away. It is valid for as long as you choose there, then you need a new one.

2. Copy `.env.example` to `.env` and fill in your values, without spaces, quotation marks or the `$` sign (`make setup` creates the file for you if it doesn't exist yet):
   - `GOOGLE_BOOKS_API_KEY` - Your Google Books API key. Without it, or when its daily limit is reached, the search only shows books from the German National Library, covers only come from Hardcover and Open Library, books have no preview, and only recommended books can have a summary, from Hardcover. Google shows your limit in the Google Cloud console under "Quotas" of the Books API
   - `HARDCOVER_API_TOKEN` - Your Hardcover token. Without it, or when it has expired, there are only recommendations from friends, without the ratings of other readers, and covers only come from Open Library and Google Books. `make logs` tells you why
   - `ADMIN_USERNAME` - The name of the admin account, with up to 20 characters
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

## Pictures of the Decorations

The candle, the hourglass, the table clock, the lava lamp, the globe, the gramophone and the terrarium in the shop were made with a small 3D renderer in `design/decoration-renderer`. Its README describes how to change them and how to make more in the same style. The app itself doesn't need it.

## Pictures of the Bookmarks

The bookmarks are made with the same renderer. `design/bookmarks/scenes` has a script for each of them, which draws its outline, its height, its colors and its materials. To change one, edit its script and run `design/bookmarks/make.sh <name>`, which writes the picture to `frontend/src/assets/bookmarks`. `design/bookmarks/README.md` describes how that works. The app itself doesn't need it.

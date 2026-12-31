// All database tables, defined with Drizzle. After a change, run `make migration`.
import { sql, type SQL } from 'drizzle-orm'
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { firstBookmark, type Bookmark, type ExclusiveBookmark } from '../../shared/bookmarks.ts'
import type { CoverSize, Reading } from '../../shared/books.ts'
import type { DecorationKind, DecorationPlace } from '../../shared/decorations.ts'
import type { Design } from '../../shared/designs.ts'
import type { Dog } from '../../shared/dog.ts'
import type { NotificationKind } from '../../shared/friends.ts'
import type { ChoiceBook } from '../../shared/quoteOffs.ts'
import type { BookLanguage } from '../../shared/recommendations.ts'
import { firstColor, type Pose, type ShelfType, type SoldType } from '../../shared/shelf.ts'
import type { TaskKind } from '../../shared/tasks.ts'
import { createFriendCode } from './tokens.ts'

const bytes = customType<{ data: Uint8Array }>({ dataType: () => 'bytea' })

export const users = pgTable(
  'users',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    isAdmin: boolean('is_admin').notNull().default(false),
    // Only loaded to send it to a browser.
    picture: bytes('picture'),
    // Changes with each new picture. PostgreSQL takes care of it.
    pictureVersion: text('picture_version').generatedAlwaysAs((): SQL => sql`md5(${users.picture})`),
    // 8 characters without the hyphen.
    friendCode: text('friend_code').notNull().unique().$defaultFn(createFriendCode),
    // Only coins.ts changes it.
    coins: integer('coins').notNull().default(1000),
    // The wheel of fortune: the day of the last free spin in the user's own time zone, and the won spins that are left.
    lastSpin: date('last_spin'),
    respins: integer('respins').notNull().default(0),
    // The shelf: how many sections were bought for it, how many small shelves are in each row on top, the bought types, the type in use, and the color of the plastic
    // one, like #4FA3FF. Everybody has the oak one.
    sections: integer('sections').notNull().default(0),
    tops: integer('tops').array().notNull().default([]),
    // How many of both are put away. They still belong to the user.
    sectionsAway: integer('sections_away').notNull().default(0),
    topsAway: integer('tops_away').notNull().default(0),
    ownedShelves: text('owned_shelves').array().$type<SoldType[]>().notNull().default([]),
    shelfType: text('shelf_type').$type<ShelfType>().notNull().default('oak'),
    shelfColor: text('shelf_color').notNull().default(firstColor),
    // The dog bed in front of the shelf. Empty until the user buys it, and there is only one.
    dog: jsonb('dog').$type<Dog>(),
    // In which language books are recommended.
    bookLanguage: text('book_language').$type<BookLanguage>().notNull().default('en'),
    // The bookmark for all books without one of their own, and those that the user has won.
    bookmark: text('bookmark').$type<Bookmark>().notNull().default(firstBookmark),
    wonBookmarks: text('won_bookmarks').array().$type<ExclusiveBookmark[]>().notNull().default([]),
  },
  // Each username exists only once, whatever its upper and lower case.
  (table) => [uniqueIndex('users_username_unique').on(sql`lower(${table.username})`)],
)

export const sessions = pgTable(
  'sessions',
  {
    // The token itself is only in the user's cookie.
    tokenHash: text('token_hash').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('sessions_user_id_index').on(table.userId)],
)

// The links for a new password, at most one for each user.
export const resetLinks = pgTable('reset_links', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  // The token itself is only in the link.
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

// What a book is and how it looks, the same on a shelf and on a wishlist.
const bookDetails = {
  title: text('title').notNull(),
  author: text('author').notNull(),
  // Always 13 digits.
  isbn: text('isbn'),
  pages: integer('pages'),
  // The address at Open Library or Google Books. The picture itself is never saved.
  coverUrl: text('cover_url'),
  // How many pixels it has. Empty without a cover, or until coverSizes.ts has measured it.
  coverSize: jsonb('cover_size').$type<CoverSize>(),
  // Only for books whose details or cover come from Google Books, as they need a link to it.
  googleId: text('google_id'),
  // Colors like #7A5BD0.
  spineColor: text('spine_color').notNull(),
  textColor: text('text_color').notNull(),
}

// How far its reader is in a book. Friends must never learn the page, see `showProgress` in books.ts.
const progress = {
  // It stays when the user stops reading, and is 0 again after they have read the book.
  page: integer('page').notNull().default(0),
  // Only if the user has chosen another one than their usual bookmark for this book.
  bookmark: text('bookmark').$type<Bookmark>(),
}

// The books on the shelves. A user's books are deleted together with the account.
export const books = pgTable(
  'books',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ...bookDetails,
    // From the size of the original cover. Without one, it is random and chosen only once.
    height: integer('height').notNull(),
    // The place on the shelf. The browser works it out, so it is empty until then.
    pose: jsonb('pose').$type<Pose>(),
    owned: boolean('owned').notNull(),
    // Only while the user is reading it or wants to. Nobody wants to read a book that they have already read.
    reading: text('reading').$type<Reading>(),
    timesRead: integer('times_read').notNull(),
    ...progress,
    // 0.5 to 5 stars in halves, which are exact in this type.
    rating: real('rating'),
    comment: text('comment').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
    // The id of the book of somebody else that this user has given back. It is only here until they have said whether
    // this copy of it stays on their shelf. Not a reference, as the other book may be deleted in the meantime.
    returnedFrom: integer('returned_from'),
  },
  (table) => [index('books_owner_id_index').on(table.ownerId)],
)

// The covers that the users have unboxed or made. Each user gets a pattern only once, and only one cover can be on a
// book. The book itself keeps its original cover, so it shows that one again as soon as the other one is gone.
export const covers = pgTable(
  'covers',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // An id from shared/patterns.ts, only for an unboxed cover.
    pattern: text('pattern'),
    // Only for a cover that the user has made. It is always checked before it is saved, see shared/designs.ts.
    design: jsonb('design').$type<Design>(),
    // Always a book of the same user. Without one, the cover is only in their collection.
    bookId: integer('book_id')
      .unique()
      .references(() => books.id, { onDelete: 'set null' }),
  },
  (table) => [
    uniqueIndex('covers_unique').on(table.ownerId, table.pattern),
    check('covers_one_kind', sql`num_nonnulls(${table.pattern}, ${table.design}) = 1`),
  ],
)

// The decorations from the shop that the users have bought. Without a place, they are put away.
export const decorations = pgTable(
  'decorations',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<DecorationKind>().notNull(),
    // On the shelf. The browser works it out, like the places of the books.
    place: jsonb('place').$type<DecorationPlace>(),
  },
  (table) => [index('decorations_owner_id_index').on(table.ownerId)],
)

// The books on the wishlists.
export const wishes = pgTable(
  'wishes',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ...bookDetails,
    // Only links that the owner has set. The automatic ones are worked out from the details.
    amazonLink: text('amazon_link'),
    thaliaLink: text('thalia_link'),
    // The friend who is getting it as a gift. The owner must never learn that there is one, see wishes.ts.
    gifterId: integer('gifter_id').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [index('wishes_owner_id_index').on(table.ownerId), index('wishes_gifter_id_index').on(table.gifterId)],
)

// The quotes in the books, which everyone who opens a book can read. In a book of somebody else, a quote stays
// without a name when its writer's account is deleted.
export const quotes = pgTable(
  'quotes',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    bookId: integer('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    writerId: integer('writer_id').references(() => users.id, { onDelete: 'set null' }),
    page: integer('page').notNull(),
    text: text('text').notNull(),
  },
  (table) => [index('quotes_book_id_index').on(table.bookId), index('quotes_writer_id_index').on(table.writerId)],
)

// Who likes which quote. Each user can like a quote only once.
export const likes = pgTable(
  'likes',
  {
    quoteId: integer('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.quoteId, table.userId] }),
    index('likes_user_id_index').on(table.userId),
  ],
)

// The notes in the books. They have a table of their own, as only their writer may ever get them.
export const notes = pgTable(
  'notes',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    bookId: integer('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    writerId: integer('writer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    page: integer('page').notNull(),
    text: text('text').notNull(),
  },
  (table) => [index('notes_book_id_index').on(table.bookId), index('notes_writer_id_index').on(table.writerId)],
)

// Two users who are friends. The one with the lower id is always the first, so each pair exists only once.
export const friendships = pgTable(
  'friendships',
  {
    firstId: integer('first_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    secondId: integer('second_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.firstId, table.secondId] }),
    index('friendships_second_id_index').on(table.secondId),
    check('friendships_in_order', sql`${table.firstId} < ${table.secondId}`),
  ],
)

// The open friend requests. They are deleted when they are accepted or declined.
export const friendRequests = pgTable(
  'friend_requests',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    fromId: integer('from_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    toId: integer('to_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [
    uniqueIndex('friend_requests_unique').on(table.fromId, table.toId),
    index('friend_requests_to_id_index').on(table.toId),
  ],
)

// The open requests to borrow a book. They are deleted when they are answered or taken back.
export const borrowRequests = pgTable(
  'borrow_requests',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    bookId: integer('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    // Who would like to borrow it.
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [
    uniqueIndex('borrow_requests_unique').on(table.bookId, table.userId),
    index('borrow_requests_user_id_index').on(table.userId),
  ],
)

// The books that are lent right now, each to one user. The borrower has the same book on their shelf, with a place
// and details of their own.
export const loans = pgTable(
  'loans',
  {
    bookId: integer('book_id')
      .primaryKey()
      .references(() => books.id, { onDelete: 'cascade' }),
    borrowerId: integer('borrower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // The same as in the table of the books, but on the shelf of the borrower.
    pose: jsonb('pose').$type<Pose>(),
    reading: text('reading').$type<Reading>(),
    timesRead: integer('times_read').notNull().default(0),
    ...progress,
    rating: real('rating'),
    comment: text('comment').notNull().default(''),
  },
  (table) => [index('loans_borrower_id_index').on(table.borrowerId)],
)

// What has already earned coins, as each book earns them only once for each of these. It stays when the book is
// deleted, so it knows itself what the book was. Quotes are not here, as every one of them earns coins.
export const earnings = pgTable(
  'earnings',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: text('action').$type<'added' | 'read' | 'rated' | 'lent'>().notNull(),
    // Not a reference, as the book may be gone.
    bookId: integer('book_id').notNull(),
    title: text('title').notNull(),
    author: text('author').notNull(),
    isbn: text('isbn'),
    // Only for a lent book: who had it, as it earns coins once with each friend.
    friendId: integer('friend_id').references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [index('earnings_user_id_index').on(table.userId), index('earnings_friend_id_index').on(table.friendId)],
)

// The goals that the users set for themselves, at most one of each kind for each user.
export const tasks = pgTable(
  'tasks',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<TaskKind>().notNull(),
    // Empty after the user has removed it. The rest stays, so that a new goal is not paid again.
    goal: integer('goal'),
    // The day in the user's own time zone on which the goal was last reached and paid.
    paidOn: date('paid_on'),
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind] })],
)

// The books that the users have read in each year, for their yearly goal. Like the earnings, it stays when the book is
// deleted, and so it is not a reference to it.
export const readBooks = pgTable(
  'read_books',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    bookId: integer('book_id').notNull(),
    title: text('title').notNull(),
    author: text('author').notNull(),
    isbn: text('isbn'),
    // How many times the user had read it before. If they go back to this number, the book no longer counts.
    timesBefore: integer('times_before').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.year, table.bookId] })],
)

// When the users started and finished their books, one row for each time they read one. Nothing shows it yet. Like the
// books of the year, it stays when the book is deleted, and so it is not a reference to it.
export const reads = pgTable(
  'reads',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookId: integer('book_id').notNull(),
    title: text('title').notNull(),
    author: text('author').notNull(),
    isbn: text('isbn'),
    // Days in the user's own time zone. The start is empty if they never said that they were reading it, and the end
    // as long as they are not done.
    startedOn: date('started_on'),
    finishedOn: date('finished_on'),
    // How many times the user had read it before, only together with the end. If they go back to this number, it is
    // no longer finished.
    timesBefore: integer('times_before'),
  },
  (table) => [
    index('reads_user_id_index').on(table.userId),
    uniqueIndex('reads_one_open').on(table.userId, table.bookId).where(sql`${table.finishedOn} is null`),
    check('reads_has_a_day', sql`num_nonnulls(${table.startedOn}, ${table.finishedOn}) > 0`),
  ],
)

// How many pages the users have read in each book on each day, for their daily goal. Like the reads, it stays when the
// book is deleted, and so it is not a reference to it.
export const readPages = pgTable(
  'read_pages',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // In the user's own time zone.
    day: date('day').notNull(),
    bookId: integer('book_id').notNull(),
    // Below 0 if the user has corrected a page from an earlier day. It counts as 0 then.
    pages: integer('pages').notNull(),
    // Those of them that were only counted because the user has read the book to its end, as they may take that back.
    rest: integer('rest').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day, table.bookId] })],
)

// The favorite books of the users, at most five for each. They come from their own shelf, where borrowed books are too.
export const topBooks = pgTable(
  'top_books',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookId: integer('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    // Only for the order. A book that is gone leaves a gap, which nobody gets to see.
    position: integer('position').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.bookId] }),
    index('top_books_book_id_index').on(table.bookId),
  ],
)

// The quote offs: two friends guess from which books the same quotes are. The finished ones stay for the leaderboard,
// and those that were declined or that ran out only so that their quotes don't come again soon.
export const quoteOffs = pgTable(
  'quote_offs',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    // Only empty in finished rounds, as deleteUser.ts deletes all others together with the account.
    challengerId: integer('challenger_id').references(() => users.id, { onDelete: 'set null' }),
    opponentId: integer('opponent_id').references(() => users.id, { onDelete: 'set null' }),
    // The challenger plays first. After that, the opponent is invited, and plays once they have accepted.
    state: text('state').$type<'challenging' | 'invited' | 'accepted' | 'finished' | 'ended'>().notNull(),
    // Copies, so that nothing that happens on the shelves changes the round. The book is its place in the list.
    quotes: jsonb('quotes').$type<{ text: string; book: number }[]>().notNull(),
    books: jsonb('books').$type<ChoiceBook[]>().notNull(),
    // The chosen books, or null for a quote whose time was over.
    challengerAnswers: jsonb('challenger_answers').$type<(number | null)[]>().notNull().default([]),
    opponentAnswers: jsonb('opponent_answers').$type<(number | null)[]>().notNull().default([]),
    // Since when the next quote can be seen by the one who plays. Empty between two quotes.
    askedAt: timestamp('asked_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    // The one of the challenger. It says when the day of the round begins.
    zone: text('zone').notNull(),
    // From here on, only for finished rounds.
    challengerScore: integer('challenger_score'),
    opponentScore: integer('opponent_score'),
    challengerCoins: integer('challenger_coins'),
    opponentCoins: integer('opponent_coins'),
    // Whether they have seen the result. Only then they get their coins.
    challengerSeen: boolean('challenger_seen').notNull().default(false),
    opponentSeen: boolean('opponent_seen').notNull().default(false),
    // The day that the coins are for, if anybody gets some. Each player only gets them once a day with the same friend.
    paidOn: date('paid_on'),
  },
  (table) => [
    uniqueIndex('quote_offs_one_open')
      .on(sql`least(${table.challengerId}, ${table.opponentId})`, sql`greatest(${table.challengerId}, ${table.opponentId})`)
      .where(sql`${table.state} in ('challenging', 'invited', 'accepted')`),
    index('quote_offs_challenger_id_index').on(table.challengerId),
    index('quote_offs_opponent_id_index').on(table.opponentId),
  ],
)

export const notifications = pgTable(
  'notifications',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    // Who gets it.
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<NotificationKind>().notNull(),
    // Whom it is about. Can be empty, for kinds that are about nobody who still has an account.
    personId: integer('person_id').references(() => users.id, { onDelete: 'cascade' }),
    // Only while a friend request is open. The notification disappears together with it.
    requestId: integer('request_id')
      .unique()
      .references(() => friendRequests.id, { onDelete: 'cascade' }),
    // The same for a request to borrow a book.
    borrowRequestId: integer('borrow_request_id')
      .unique()
      .references(() => borrowRequests.id, { onDelete: 'cascade' }),
    // The quote off it is about. An invitation is deleted as soon as it is answered.
    quoteOffId: integer('quote_off_id').references(() => quoteOffs.id, { onDelete: 'cascade' }),
    // The book it is about, if any. Only its title, as the book itself may be gone later.
    bookTitle: text('book_title'),
    seen: boolean('seen').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('notifications_user_id_index').on(table.userId),
    index('notifications_person_id_index').on(table.personId),
    index('notifications_quote_off_id_index').on(table.quoteOffId),
  ],
)

// The accounts created in the last hour, only for the limit per internet connection. It is not
// connected with the users, so nobody can see later who used which connection.
export const signUps = pgTable('sign_ups', {
  network: text('network').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

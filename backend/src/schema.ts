// All database tables, defined with Drizzle. After a change, run `make migration`.
import { sql, type SQL } from 'drizzle-orm'
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type { Pose } from '../../shared/shelf.ts'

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

// The books on the shelves. A user's books are deleted together with the account.
export const books = pgTable(
  'books',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    author: text('author').notNull(),
    // Always 13 digits.
    isbn: text('isbn'),
    pages: integer('pages'),
    // The address at Open Library or Google Books. The picture itself is never saved.
    coverUrl: text('cover_url'),
    // Only for books whose details or cover come from Google Books, as they need a link to it.
    googleId: text('google_id'),
    // Colors like #7A5BD0.
    spineColor: text('spine_color').notNull(),
    textColor: text('text_color').notNull(),
    // Random, and chosen only once.
    height: integer('height').notNull(),
    // The place on the shelf. The browser works it out, so it is empty until then.
    pose: jsonb('pose').$type<Pose>(),
    owned: boolean('owned').notNull(),
    timesRead: integer('times_read').notNull(),
    // 1 to 5 stars.
    rating: integer('rating'),
    comment: text('comment').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('books_owner_id_index').on(table.ownerId)],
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

// The accounts created in the last hour, only for the limit per internet connection. It is not
// connected with the users, so nobody can see later who used which connection.
export const signUps = pgTable('sign_ups', {
  network: text('network').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

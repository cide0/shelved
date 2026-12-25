// All database tables, defined with Drizzle. After a change, run `make migration`.
import { sql, type SQL } from 'drizzle-orm'
import {
  boolean,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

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

// The accounts created in the last hour, only for the limit per internet connection. It is not
// connected with the users, so nobody can see later who used which connection.
export const signUps = pgTable('sign_ups', {
  network: text('network').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { expect, it } from 'vitest'

const migrations = fileURLToPath(new URL('../migrations', import.meta.url))

/** What books, loans and accounts from before there were bookmarks have now. */
const noProgress = { page: 0, bookmark: null }
const noBookmarks = { bookmark: 'classic', won_bookmarks: [] }

/** Applies all migrations before this one, then fills the tables, then applies the others. */
async function migrateFrom(first: number, fill: (db: PgliteDatabase) => Promise<unknown>): Promise<PgliteDatabase> {
  const before = await mkdtemp(join(tmpdir(), 'shelved-'))
  await cp(migrations, before, { recursive: true })
  const path = join(before, 'meta/_journal.json')
  const journal = JSON.parse(await readFile(path, 'utf8'))
  journal.entries = journal.entries.filter(({ idx }: { idx: number }) => idx < first)
  await writeFile(path, JSON.stringify(journal))

  const db = drizzle(new PGlite())
  await migrate(db, { migrationsFolder: before })
  await fill(db)
  await migrate(db, { migrationsFolder: migrations })
  await rm(before, { recursive: true })
  return db
}

it('gives everybody who already has an account a friend code of their own', async () => {
  const db = await migrateFrom(6, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash) select 'user ' || n, 'x' from generate_series(1, 200) n`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, times_read, comment)
      select id, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, 0, '' from users`)
  })

  const { rows } = await db.execute<{ username: string; code: string }>(sql`
    select username, friend_code as code from users join books on owner_id = users.id order by users.id`)
  expect(rows.map(({ username }) => username)).toEqual(Array.from({ length: 200 }, (_, i) => `user ${i + 1}`))
  for (const { code } of rows) expect(code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/)
  expect(new Set(rows.map(({ code }) => code)).size).toBe(200)
}, 20_000)

it('keeps all books when the wishlists are added', async () => {
  const all = sql`select * from books order by id`
  let old: unknown[] = []
  const db = await migrateFrom(8, async (db) => {
    await db.execute(sql`insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH')`)
    await db.execute(sql`
      insert into books
        (owner_id, title, author, isbn, google_id, spine_color, text_color, height, pose, owned, times_read, rating, comment)
      select id, 'Momo ' || n, 'Michael Ende', '9783522202107', 'XvApAQAAMAAJ', '#7A5BD0', '#FFFFFF', 140,
        '{"x":1,"y":2,"angle":3}', true, 2, 5, 'Good.' from users, generate_series(1, 3) n`)
    old = (await db.execute(all)).rows
  })
  expect(old).toHaveLength(3)
  expect((await db.execute(all)).rows).toEqual(old.map((row) => ({ ...(row as object), returned_from: null, cover_size: null, reading: null, ...noProgress })))
  expect((await db.execute(sql`select * from wishes`)).rows).toEqual([])
}, 20_000)

it('keeps all notifications and open friend requests when borrowing is added', async () => {
  let old: Record<string, unknown>[] = []
  const all = sql`select * from notifications order by id`
  const db = await migrateFrom(9, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`insert into friend_requests (from_id, to_id) values (1, 2)`)
    await db.execute(sql`
      insert into notifications (user_id, kind, person_id, request_id, seen)
      values (2, 'friend_request', 1, 1, false), (1, 'friend_accepted', 2, null, true)`)
    old = (await db.execute<Record<string, unknown>>(all)).rows
  })
  expect(old).toHaveLength(2)
  expect((await db.execute(all)).rows).toEqual(old.map((row) => ({ ...row, borrow_request_id: null, quote_off_id: null, book_title: null })))
  expect((await db.execute(sql`select * from friend_requests`)).rows).toHaveLength(1)
}, 20_000)

it('gives books that are already lent an empty opinion of the borrower and no place', async () => {
  const db = await migrateFrom(10, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, times_read, rating, comment)
      values (1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, 2, 5, 'Good.')`)
    await db.execute(sql`insert into loans (book_id, borrower_id) values (1, 2)`)
  })
  expect((await db.execute(sql`select * from loans`)).rows).toEqual([
    { book_id: 1, borrower_id: 2, pose: null, reading: null, times_read: 0, rating: null, comment: '', ...noProgress },
  ])
  expect((await db.execute(sql`select times_read, rating, comment from books`)).rows).toEqual([
    { times_read: 2, rating: 5, comment: 'Good.' },
  ])
}, 20_000)

it('asks nobody about the books that were there before books could be given back', async () => {
  const db = await migrateFrom(11, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, times_read, comment)
      select 1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, n = 1, 0, '' from generate_series(1, 2) n`)
    await db.execute(sql`insert into loans (book_id, borrower_id, times_read, comment) values (1, 2, 3, 'Good.')`)
  })
  expect((await db.execute(sql`select owned, returned_from from books order by id`)).rows).toEqual([
    { owned: true, returned_from: null },
    { owned: false, returned_from: null },
  ])
  expect((await db.execute(sql`select * from loans`)).rows).toMatchObject([{ book_id: 1, borrower_id: 2, times_read: 3 }])
}, 20_000)

it('gives everybody 1,000 coins, and nothing more for what they did before there were any', async () => {
  const all = sql`select * from books order by id`
  let old: unknown[] = []
  const db = await migrateFrom(12, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, isbn, spine_color, text_color, height, owned, times_read, rating, comment)
      values (1, 'Momo', 'Michael Ende', '9783522202107', '#7A5BD0', '#FFFFFF', 140, true, 2, 5, ''),
        (1, 'Emil', 'Erich Kästner', null, '#7A5BD0', '#FFFFFF', 140, true, 0, null, ''),
        (1, 'Krabat', 'Otfried Preußler', null, '#7A5BD0', '#FFFFFF', 140, true, 0, null, '')`)
    await db.execute(sql`
      insert into loans (book_id, borrower_id, times_read, rating) values (1, 2, 0, null), (2, 2, 1, 4)`)
    old = (await db.execute(all)).rows
  })
  expect((await db.execute(all)).rows).toEqual(old.map((row) => ({ ...(row as object), cover_size: null, reading: null, ...noProgress })))
  expect((await db.execute(sql`select username, coins from users order by id`)).rows).toEqual([
    { username: 'mira', coins: 1000 },
    { username: 'jonas', coins: 1000 },
  ])
  const { rows } = await db.execute<Record<string, unknown>>(sql`select * from earnings order by user_id, book_id, action`)
  expect(rows.map(({ user_id, book_id, action }) => [user_id, book_id, action])).toEqual([
    [1, 1, 'added'], [1, 1, 'rated'], [1, 1, 'read'],
    [1, 2, 'added'],
    [1, 3, 'added'],
    [2, 2, 'rated'], [2, 2, 'read'],
  ])
  expect(rows[0]).toMatchObject({ title: 'Momo', author: 'Michael Ende', isbn: '9783522202107', friend_id: null })
}, 20_000)

it('gives everybody a free spin and keeps their coins when the wheel is added', async () => {
  const all = sql`select * from users order by id`
  let old: unknown[] = []
  const db = await migrateFrom(13, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code, coins)
      values ('mira', 'x', 'ABCDEFGH', 4200), ('jonas', 'x', 'ABCDEFGJ', 0)`)
    old = (await db.execute(all)).rows
  })
  expect(old).toHaveLength(2)
  expect((await db.execute(all)).rows).toMatchObject(old.map((row) => ({ ...(row as object), last_spin: null, respins: 0 })))
}, 20_000)

it('keeps all books and their covers when covers can be unboxed', async () => {
  const all = sql`select * from books order by id`
  let old: unknown[] = []
  const db = await migrateFrom(14, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code, coins, respins) values ('mira', 'x', 'ABCDEFGH', 4200, 2)`)
    await db.execute(sql`
      insert into books (owner_id, title, author, cover_url, spine_color, text_color, height, owned, times_read, comment)
      select 1, 'Momo', 'Michael Ende', 'https://covers.example/1.jpg', '#7A5BD0', '#FFFFFF', 140, true, 0, '' from generate_series(1, 2)`)
    old = (await db.execute(all)).rows
  })
  expect(old).toHaveLength(2)
  expect((await db.execute(all)).rows).toEqual(old.map((row) => ({ ...(row as object), cover_size: null, reading: null, ...noProgress })))
  expect((await db.execute(sql`select coins, respins from users`)).rows).toEqual([{ coins: 4200, respins: 2 }])
  expect((await db.execute(sql`select * from covers`)).rows).toEqual([])

  // Each pattern once per user, and each book at most one cover.
  const add = (pattern: string, book: number | null) =>
    db.execute(sql`insert into covers (owner_id, pattern, book_id) values (1, ${pattern}, ${book})`)
  await add('mushrooms-forest-3', 1)
  await expect(add('mushrooms-forest-3', 2)).rejects.toThrow()
  await expect(add('plaid-cherry-1', 1)).rejects.toThrow()
}, 20_000)

it('gives everybody an oak shelf without more sections, and keeps their books, places and coins', async () => {
  const all = [sql`select * from users order by id`, sql`select * from books order by id`, sql`select * from loans`]
  let old: unknown[][] = []
  const db = await migrateFrom(15, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code, coins, respins)
      values ('mira', 'x', 'ABCDEFGH', 4200, 2), ('jonas', 'x', 'ABCDEFGJ', 0, 0)`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, times_read, comment, pose)
      select 1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, 0, '', '{"x": 100.25, "y": 121, "angle": 0}'
      from generate_series(1, 2)`)
    await db.execute(sql`insert into loans (book_id, borrower_id, pose) values (1, 2, '{"x": 70, "y": 121, "angle": 0}')`)
    for (const table of all) old.push((await db.execute(table)).rows)
  })
  const [accounts, ...others] = old
  expect(accounts).toHaveLength(2)
  const look = { sections: 0, tops: [], sections_away: 0, tops_away: 0, owned_shelves: [], shelf_type: 'oak', shelf_color: '#4FA3FF', dog: null, book_language: 'en', ...noBookmarks }
  expect((await db.execute(all[0]!)).rows).toEqual(accounts!.map((row) => ({ ...(row as object), ...look })))
  const [oldBooks, oldLoans] = others
  expect((await db.execute(all[1]!)).rows).toEqual(oldBooks!.map((row) => ({ ...(row as object), cover_size: null, reading: null, ...noProgress })))
  expect((await db.execute(all[2]!)).rows).toEqual(oldLoans!.map((row) => ({ ...(row as object), reading: null, ...noProgress })))
}, 20_000)

it('keeps everything on the shelves when decorations are added', async () => {
  const all = [sql`select * from users order by id`, sql`select * from books order by id`, sql`select * from covers`]
  const old: unknown[][] = []
  const db = await migrateFrom(16, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code, coins, sections, owned_shelves, shelf_type)
      values ('mira', 'x', 'ABCDEFGH', 4200, 2, '{dark}', 'dark')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, times_read, comment, pose)
      select 1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, 0, '', '{"x": 100.25, "y": 121, "angle": 0}'
      from generate_series(1, 2)`)
    await db.execute(sql`insert into covers (owner_id, pattern, book_id) values (1, 'mushrooms-forest-3', 1)`)
    for (const table of all) old.push((await db.execute(table)).rows)
  })
  expect(old.map(({ length }) => length)).toEqual([1, 2, 1])
  for (const [i, rows] of old.entries()) expect((await db.execute(all[i]!)).rows).toMatchObject(rows)
  expect((await db.execute(sql`select * from decorations`)).rows).toEqual([])
}, 20_000)

it('keeps the accounts and decorations when the dog is added, which nobody has yet', async () => {
  const all = [sql`select * from users order by id`, sql`select * from decorations order by id`]
  const old: unknown[][] = []
  const db = await migrateFrom(17, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code, coins, sections, owned_shelves, shelf_type)
      values ('mira', 'x', 'ABCDEFGH', 4200, 2, '{dark}', 'dark'), ('jonas', 'x', 'ABCDEFGJ', 0, 0, '{}', 'oak')`)
    await db.execute(sql`insert into decorations (owner_id, kind, place) values (1, 'plant', '{"x": 300, "bay": 1}'), (1, 'cactus', null)`)
    for (const table of all) old.push((await db.execute(table)).rows)
  })
  const [accounts, decorations] = old
  expect([accounts!.length, decorations!.length]).toEqual([2, 2])
  expect((await db.execute(all[0]!)).rows).toEqual(accounts!.map((row) => ({ ...(row as object), dog: null, tops: [], sections_away: 0, tops_away: 0, book_language: 'en', ...noBookmarks })))
  expect((await db.execute(all[1]!)).rows).toEqual(decorations)
}, 20_000)

it('keeps all unboxed covers when users can make their own', async () => {
  const all = sql`select * from covers order by id`
  let old: unknown[] = []
  const db = await migrateFrom(18, async (db) => {
    await db.execute(sql`insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, times_read, comment)
      values (1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, 0, '')`)
    await db.execute(sql`
      insert into covers (owner_id, pattern, book_id) values (1, 'mushrooms-forest-3', 1), (1, 'plaid-cherry-1', null)`)
    old = (await db.execute(all)).rows
  })
  expect(old).toHaveLength(2)
  expect((await db.execute(all)).rows).toEqual(old.map((row) => ({ ...(row as object), design: null })))

  // Each cover is either unboxed or made. A user can have several of their own.
  const add = (pattern: string | null, design: string | null) =>
    db.execute(sql`insert into covers (owner_id, pattern, design) values (1, ${pattern}, ${design})`)
  await add(null, '{}')
  await add(null, '{}')
  await expect(add(null, null)).rejects.toThrow()
  await expect(add('fish-ocean-2', '{}')).rejects.toThrow()
  await expect(add('plaid-cherry-1', null)).rejects.toThrow()
}, 20_000)

it('turns the fireplaces into gramophones at the same place and keeps all other decorations', async () => {
  const all = sql`select * from decorations order by id`
  let old: Record<string, unknown>[] = []
  const db = await migrateFrom(21, async (db) => {
    await db.execute(sql`insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH')`)
    await db.execute(sql`
      insert into decorations (owner_id, kind, place)
      values (1, 'fireplace', '{"x": 300, "bay": 1}'), (1, 'globe', '{"x": 100, "bay": 0}'), (1, 'fireplace', null)`)
    old = (await db.execute<Record<string, unknown>>(all)).rows
  })
  expect(old.map(({ kind }) => kind)).toEqual(['fireplace', 'globe', 'fireplace'])
  expect((await db.execute(all)).rows).toEqual(old.map((row) => (row.kind === 'fireplace' ? { ...row, kind: 'gramophone' } : row)))
}, 20_000)

it('no longer says that somebody wants to read a book they have already read', async () => {
  const states = sql`select reading, times_read from books order by id`
  const onLoan = sql`select reading, times_read from loans order by book_id`
  const db = await migrateFrom(26, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, comment, reading, times_read)
      select 1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, '', reading, times
      from (values (1, 'wanted', 2), (2, 'wanted', 0), (3, 'now', 2), (4, null, 2)) as v (n, reading, times) order by n`)
    await db.execute(sql`
      insert into loans (book_id, borrower_id, reading, times_read) values (1, 2, 'wanted', 0), (2, 2, 'wanted', 1), (3, 2, 'now', 1)`)
  })
  expect((await db.execute(states)).rows).toEqual([
    { reading: null, times_read: 2 },
    { reading: 'wanted', times_read: 0 },
    { reading: 'now', times_read: 2 },
    { reading: null, times_read: 2 },
  ])
  expect((await db.execute(onLoan)).rows).toEqual([
    { reading: 'wanted', times_read: 0 },
    { reading: null, times_read: 1 },
    { reading: 'now', times_read: 1 },
  ])
}, 20_000)

it('pays nothing again for quote offs that were finished before the result had to be seen', async () => {
  const db = await migrateFrom(29, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`
      insert into quote_offs (challenger_id, opponent_id, state, quotes, books, expires_at, zone)
      select 1, 2, state, '[]', '[]', now(), 'UTC'
      from (values (1, 'finished'), (2, 'ended'), (3, 'accepted'), (4, 'finished')) as v (n, state) order by n`)
  })
  const { rows } = await db.execute(sql`select state, challenger_seen, opponent_seen from quote_offs order by id`)
  expect(rows).toEqual(
    ['finished', 'ended', 'accepted', 'finished'].map((state) => {
      const isSeen = state === 'finished'
      return { state, challenger_seen: isSeen, opponent_seen: isSeen }
    }),
  )
}, 20_000)

it('keeps all books, loans and books of the year when the days of reading are added, and invents no days', async () => {
  const all = [sql`select * from books order by id`, sql`select * from loans`, sql`select * from read_books`]
  const old: unknown[][] = []
  const db = await migrateFrom(30, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, comment, reading, times_read)
      select 1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, '', reading, times
      from (values (1, 'now', 0), (2, null, 2)) as v (n, reading, times) order by n`)
    await db.execute(sql`insert into loans (book_id, borrower_id, reading, times_read) values (2, 2, 'now', 1)`)
    await db.execute(sql`
      insert into read_books (user_id, year, book_id, title, author, times_before) values (1, 2026, 2, 'Momo', 'Michael Ende', 1)`)
    for (const table of all) old.push((await db.execute(table)).rows)
  })
  expect(old.map(({ length }) => length)).toEqual([2, 1, 1])
  for (const [i, rows] of old.entries()) {
    const more = i < 2 ? noProgress : {}
    expect((await db.execute(all[i]!)).rows).toEqual(rows.map((row) => ({ ...(row as object), ...more })))
  }
  expect((await db.execute(sql`select * from reads`)).rows).toEqual([])

  // Each read has at least one of the two days, and only one read of each book is open.
  const add = (user: number, start: string | null, end: string | null) =>
    db.execute(sql`
      insert into reads (user_id, book_id, title, author, started_on, finished_on)
      values (${user}, 1, 'Momo', 'Michael Ende', ${start}, ${end})`)
  await add(1, '2026-12-01', null)
  await add(2, '2026-12-01', null)
  await add(1, null, '2026-12-02')
  await add(1, '2026-12-01', '2026-12-02')
  await expect(add(1, '2026-12-03', null)).rejects.toThrow()
  await expect(add(1, null, null)).rejects.toThrow()
}, 20_000)

it('keeps all ratings when they can have half stars', async () => {
  const all = sql`select id, title, rating from books order by id`
  const onLoan = sql`select book_id, comment, rating from loans order by book_id`
  let old: unknown[][] = []
  const db = await migrateFrom(31, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, comment, times_read, rating)
      select 1, 'Book ' || n, 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, '', 1, nullif(n, 6) from generate_series(1, 6) n`)
    await db.execute(sql`
      insert into loans (book_id, borrower_id, rating, comment) values (1, 2, 4, 'Good.'), (2, 2, null, '')`)
    old = [(await db.execute(all)).rows, (await db.execute(onLoan)).rows]
  })
  expect(old[0]!.map((row) => (row as { rating: unknown }).rating)).toEqual([1, 2, 3, 4, 5, null])
  expect([(await db.execute(all)).rows, (await db.execute(onLoan)).rows]).toEqual(old)

  await db.execute(sql`update books set rating = 3.5 where id = 1`)
  await db.execute(sql`update loans set rating = 0.5 where book_id = 1`)
  expect((await db.execute(all)).rows[0]).toMatchObject({ rating: 3.5 })
  expect((await db.execute(onLoan)).rows[0]).toMatchObject({ rating: 0.5 })
}, 20_000)

it('keeps all wishes when friends can get them as a gift, and nobody is getting one yet', async () => {
  const all = sql`select * from wishes order by id`
  let old: unknown[] = []
  const db = await migrateFrom(32, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code) values ('mira', 'x', 'ABCDEFGH'), ('jonas', 'x', 'ABCDEFGJ')`)
    await db.execute(sql`insert into friendships (first_id, second_id) values (1, 2)`)
    await db.execute(sql`
      insert into wishes (owner_id, title, author, isbn, pages, spine_color, text_color, amazon_link)
      values (1, 'Momo', 'Michael Ende', '9783522202107', 304, '#7A5BD0', '#FFFFFF', 'https://shop.example/'),
        (2, 'Emma', 'Jane Austen', null, null, '#A31C0E', '#FFFFFF', null)`)
    old = (await db.execute(all)).rows
  })
  expect(old).toHaveLength(2)
  expect((await db.execute(all)).rows).toEqual(old.map((row) => ({ ...(row as object), gifter_id: null })))
}, 20_000)

it('starts all books at page 0 with the usual bookmark when the progress is added, and counts no pages', async () => {
  const all = [sql`select * from users order by id`, sql`select * from books order by id`, sql`select * from loans`]
  const old: unknown[][] = []
  const db = await migrateFrom(33, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code, coins, respins)
      values ('mira', 'x', 'ABCDEFGH', 4200, 2), ('jonas', 'x', 'ABCDEFGJ', 0, 0)`)
    await db.execute(sql`
      insert into books (owner_id, title, author, pages, spine_color, text_color, height, owned, comment, reading, times_read)
      select 1, 'Momo', 'Michael Ende', 304, '#7A5BD0', '#FFFFFF', 140, true, '', reading, times
      from (values (1, 'now', 0), (2, null, 2)) as v (n, reading, times) order by n`)
    await db.execute(sql`insert into loans (book_id, borrower_id, reading, times_read) values (2, 2, 'now', 1)`)
    for (const table of all) old.push((await db.execute(table)).rows)
  })
  expect(old.map(({ length }) => length)).toEqual([2, 2, 1])
  for (const [i, rows] of old.entries()) {
    const more = i ? noProgress : noBookmarks
    expect((await db.execute(all[i]!)).rows).toEqual(rows.map((row) => ({ ...(row as object), ...more })))
  }
  expect((await db.execute(sql`select * from read_pages`)).rows).toEqual([])
}, 20_000)

it('turns the cathedral into the raven and the cat into the wiener dog wherever they are used, and keeps all other bookmarks', async () => {
  const onUsers = sql`select bookmark, won_bookmarks from users order by id`
  const inBooks = sql`select bookmark from books order by id`
  const inLoans = sql`select bookmark from loans order by book_id`
  const db = await migrateFrom(34, async (db) => {
    await db.execute(sql`
      insert into users (username, password_hash, friend_code, bookmark, won_bookmarks)
      values ('mira', 'x', 'ABCDEFGH', 'cat', '{dragon,cat,koi,cathedral}'), ('jonas', 'x', 'ABCDEFGJ', 'cathedral', '{cathedral}'),
        ('lena', 'x', 'ABCDEFGK', 'classic', '{cat}'), ('emil', 'x', 'ABCDEFGL', 'koi', '{koi,dragon}')`)
    await db.execute(sql`
      insert into books (owner_id, title, author, spine_color, text_color, height, owned, comment, reading, times_read, bookmark)
      select 1, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, '', 'now', 0, bookmark
      from (values (1, 'cat'), (2, 'cathedral'), (3, 'dragon'), (4, null)) as v (n, bookmark) order by n`)
    await db.execute(sql`
      insert into loans (book_id, borrower_id, reading, times_read, bookmark)
      values (1, 2, 'now', 0, 'cathedral'), (2, 2, 'now', 0, 'cat'), (3, 2, 'now', 0, null), (4, 2, 'now', 0, 'koi')`)
  })
  expect((await db.execute(onUsers)).rows).toEqual([
    { bookmark: 'dachshund', won_bookmarks: ['dragon', 'dachshund', 'koi', 'raven'] },
    { bookmark: 'raven', won_bookmarks: ['raven'] },
    { bookmark: 'classic', won_bookmarks: ['dachshund'] },
    { bookmark: 'koi', won_bookmarks: ['koi', 'dragon'] },
  ])
  const bookmarksOf = async (all: typeof inBooks) => (await db.execute(all)).rows.map((row) => (row as { bookmark: unknown }).bookmark)
  expect(await bookmarksOf(inBooks)).toEqual(['dachshund', 'raven', 'dragon', null])
  expect(await bookmarksOf(inLoans)).toEqual(['raven', 'dachshund', null, 'koi'])
}, 20_000)

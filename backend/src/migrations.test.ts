import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { expect, it } from 'vitest'

const migrations = fileURLToPath(new URL('../migrations', import.meta.url))

it('gives everybody who already has an account a friend code of their own', async () => {
  const before = await mkdtemp(join(tmpdir(), 'shelved-'))
  await cp(migrations, before, { recursive: true })
  const path = join(before, 'meta/_journal.json')
  const journal = JSON.parse(await readFile(path, 'utf8'))
  journal.entries = journal.entries.filter(({ idx }: { idx: number }) => idx < 6)
  await writeFile(path, JSON.stringify(journal))

  const db = drizzle(new PGlite())
  await migrate(db, { migrationsFolder: before })
  await db.execute(sql`
    insert into users (username, password_hash) select 'user ' || n, 'x' from generate_series(1, 200) n`)
  await db.execute(sql`
    insert into books (owner_id, title, author, spine_color, text_color, height, owned, times_read, comment)
    select id, 'Momo', 'Michael Ende', '#7A5BD0', '#FFFFFF', 140, true, 0, '' from users`)
  await migrate(db, { migrationsFolder: migrations })

  const { rows } = await db.execute<{ username: string; code: string }>(sql`
    select username, friend_code as code from users join books on owner_id = users.id order by users.id`)
  expect(rows.map(({ username }) => username)).toEqual(Array.from({ length: 200 }, (_, i) => `user ${i + 1}`))
  for (const { code } of rows) expect(code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/)
  expect(new Set(rows.map(({ code }) => code)).size).toBe(200)
  await rm(before, { recursive: true })
}, 20_000)

import { sql } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { checkLogin } from './accounts.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { hashPassword } from './passwords.ts'
import { createResetLink, deleteExpiredResetLinks, findResetLink, useResetLink } from './resetLinks.ts'
import { resetLinks, users } from './schema.ts'
import { createSession, findSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let mira: number
let noah: number

beforeAll(async () => {
  db = await createTestDatabase()
})

beforeEach(async () => {
  await db.delete(users)
  const passwordHash = await hashPassword('correct horse')
  const names = [{ username: 'Mira', passwordHash }, { username: 'Noah', passwordHash }]
  const created = await db.insert(users).values(names).returning()
  mira = created[0]!.id
  noah = created[1]!.id
})

/** Lets time pass for all links. */
const pass = (time: string) =>
  db.update(resetLinks).set({ expiresAt: sql`${resetLinks.expiresAt} - ${time}::interval` })

const create = async (id = mira) => (await createResetLink(db, id))!

describe('reset links', () => {
  it('lead to their user, however often they are opened', async () => {
    const { token } = await create()
    for (let i = 0; i < 3; i++) expect(await findResetLink(db, token)).toBe('Mira')
  })

  it('are long, random and saved without the token itself', async () => {
    const { token } = await create()
    expect(token).toMatch(/^[\w-]{43}$/)
    expect((await create()).token).not.toBe(token)
    const { token: saved } = await create()
    expect(JSON.stringify(await db.select().from(resetLinks))).not.toContain(saved)
  })

  it('are not found with a made-up token', async () => {
    await create()
    for (const token of ['', 'made-up']) {
      expect(await findResetLink(db, token)).toBeUndefined()
      expect(await useResetLink(db, token, 'better horse')).toBeUndefined()
    }
  })

  it('set the password once', async () => {
    const { token } = await create()
    expect(await checkLogin(db, 'Mira', 'correct horse')).toBeDefined()
    expect(await useResetLink(db, token, 'better horse')).toBe('Mira')
    expect(await checkLogin(db, 'Mira', 'better horse')).toBeDefined()
    expect(await checkLogin(db, 'Mira', 'correct horse')).toBeUndefined()

    expect(await findResetLink(db, token)).toBeUndefined()
    expect(await useResetLink(db, token, 'third horse')).toBeUndefined()
    expect(await checkLogin(db, 'Mira', 'better horse')).toBeDefined()
    expect(await checkLogin(db, 'Noah', 'correct horse')).toBeDefined()
  })

  it('work for one of two simultaneous tries', async () => {
    const { token } = await create()
    const passwords = ['first horse', 'second horse']
    const results = await Promise.all(passwords.map((password) => useResetLink(db, token, password)))
    expect(results.filter(Boolean)).toHaveLength(1)
    const winner = passwords[results.indexOf('Mira')]!
    expect(await checkLogin(db, 'Mira', winner)).toBeDefined()
  })

  it('end all logins of this user, and only these', async () => {
    const { token } = await create()
    const [phone, desktop, other] = [
      await createSession(db, mira),
      await createSession(db, mira),
      await createSession(db, noah),
    ]
    expect(await findSession(db, phone)).toBeDefined()
    await useResetLink(db, token, 'better horse')
    expect(await findSession(db, phone)).toBeUndefined()
    expect(await findSession(db, desktop)).toBeUndefined()
    expect(await findSession(db, other)).toBeDefined()
  })

  it('stop working when there is a newer one for the same user', async () => {
    const older = await create()
    const others = await create(noah)
    const newer = await create()
    expect([older.replaced, others.replaced, newer.replaced]).toEqual([false, false, true])
    expect(await findResetLink(db, older.token)).toBeUndefined()
    expect(await useResetLink(db, older.token, 'better horse')).toBeUndefined()
    expect(await findResetLink(db, newer.token)).toBe('Mira')
    expect(await findResetLink(db, others.token)).toBe('Noah')
  })

  it('work for 24 hours', async () => {
    const { token } = await create()
    await pass('23 hours 59 minutes')
    expect(await findResetLink(db, token)).toBe('Mira')
    await pass('1 minute')
    expect(await findResetLink(db, token)).toBeUndefined()
    expect(await useResetLink(db, token, 'better horse')).toBeUndefined()
    expect(await checkLogin(db, 'Mira', 'correct horse')).toBeDefined()
  })

  it('do not count as replaced when the older one was over or used', async () => {
    const { token } = await create()
    await useResetLink(db, token, 'better horse')
    expect((await create()).replaced).toBe(false)
    await pass('24 hours')
    expect((await create()).replaced).toBe(false)
  })

  it('are cleaned up once they are over', async () => {
    await create()
    await pass('24 hours')
    await create(noah)
    await deleteExpiredResetLinks(db)
    expect(await db.select({ userId: resetLinks.userId }).from(resetLinks)).toEqual([{ userId: noah }])
  })

  it('go away together with their user, who gets no new ones', async () => {
    const { token } = await create()
    await deleteUser(db, mira)
    expect(await db.$count(resetLinks)).toBe(0)
    expect(await useResetLink(db, token, 'better horse')).toBeUndefined()
    expect(await createResetLink(db, mira)).toBeUndefined()
  })
})

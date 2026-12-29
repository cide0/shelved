import { sql } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { checkLogin, setPassword } from './accounts.ts'
import type { Database } from './database.ts'
import { hashPassword } from './passwords.ts'
import { sessions, users } from './schema.ts'
import {
  createSession,
  deleteExpiredSessions,
  deleteOtherSessions,
  deleteSession,
  findSession,
  startSession,
} from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let userId: number

beforeAll(async () => {
  db = await createTestDatabase()
})

beforeEach(async () => {
  await db.delete(users)
  const [user] = await db.insert(users).values({ username: 'Mira', passwordHash: '-' }).returning()
  userId = user!.id
})

/** Lets time pass for all sessions. */
const pass = (time: string) =>
  db.update(sessions).set({ expiresAt: sql`${sessions.expiresAt} - ${time}::interval` })

const count = async () => (await db.select().from(sessions)).length

describe('sessions', () => {
  it('lead to their user, without the password', async () => {
    const token = await createSession(db, userId)
    expect(await findSession(db, token)).toEqual({
      user: { id: userId, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' },
      renewed: false,
    })
  })

  it('are saved without the token itself', async () => {
    const token = await createSession(db, userId)
    expect(token.length).toBeGreaterThan(40)
    expect(JSON.stringify(await db.select().from(sessions))).not.toContain(token)
  })

  it('are not found with a wrong token', async () => {
    await createSession(db, userId)
    expect(await findSession(db, 'wrong')).toBeUndefined()
  })

  it('last until 30 days after the last visit', async () => {
    const token = await createSession(db, userId)
    await pass('29 days 23 hours')
    expect(await findSession(db, token)).toMatchObject({ renewed: true })
    await pass('29 days 23 hours')
    expect(await findSession(db, token)).toBeDefined()
    await pass('30 days')
    expect(await findSession(db, token)).toBeUndefined()
  })

  it('are not written to the database again on every call', async () => {
    const token = await createSession(db, userId)
    await pass('30 minutes')
    expect(await findSession(db, token)).toMatchObject({ renewed: false })
    await pass('31 minutes')
    expect(await findSession(db, token)).toMatchObject({ renewed: true })
    expect(await findSession(db, token)).toMatchObject({ renewed: false })
  })

  it('end one by one', async () => {
    const [phone, desktop] = [await createSession(db, userId), await createSession(db, userId)]
    await deleteSession(db, phone)
    expect(await findSession(db, phone)).toBeUndefined()
    expect(await findSession(db, desktop)).toBeDefined()
  })

  it('end everywhere else, but not for other users', async () => {
    const [phone, desktop] = [await createSession(db, userId), await createSession(db, userId)]
    const [other] = await db.insert(users).values({ username: 'Noah', passwordHash: '-' }).returning()
    const noah = await createSession(db, other!.id)
    await deleteOtherSessions(db, userId, desktop)
    expect(await findSession(db, phone)).toBeUndefined()
    expect(await findSession(db, desktop)).toBeDefined()
    expect(await findSession(db, noah)).toBeDefined()
  })

  it('are cleaned up once they are over', async () => {
    await createSession(db, userId)
    await pass('30 days')
    await createSession(db, userId)
    await deleteExpiredSessions(db)
    expect(await count()).toBe(1)
  })

  it('go away together with their user', async () => {
    await createSession(db, userId)
    await db.delete(users)
    expect(await count()).toBe(0)
  })
})

describe('a login', () => {
  it('only starts while the password is still the one that was checked', async () => {
    await db.update(users).set({ passwordHash: await hashPassword('correct horse') })
    const checked = (await checkLogin(db, 'Mira', 'correct horse'))!
    expect(await findSession(db, (await startSession(db, checked))!)).toMatchObject({ user: { username: 'Mira' } })
    // It is changed in the moment between the check and the start.
    await setPassword(db, userId, 'better horse')
    expect(await startSession(db, checked)).toBeUndefined()
    expect(await db.$count(sessions)).toBe(1)
    await db.delete(users)
    expect(await startSession(db, checked)).toBeUndefined()
  })
})

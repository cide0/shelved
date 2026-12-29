import { eq, sql } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  checkLogin,
  cleanUsername,
  createAccount,
  createAdmin,
  deleteOldSignUps,
  listUsers,
  passwordProblem,
  userFields,
  usernameProblem,
} from './accounts.ts'
import type { User } from '../../shared/accounts.ts'
import type { Database } from './database.ts'
import { signUps, users } from './schema.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database

beforeAll(async () => {
  db = await createTestDatabase()
})

beforeEach(async () => {
  await db.delete(users)
  await db.delete(signUps)
})

const create = (username: string, network = '203.0.113.7') =>
  createAccount(db, { username, password: 'correct horse', network })

describe('username rules', () => {
  it('removes spaces around the name and keeps the rest as typed', () => {
    expect(cleanUsername('  Mira B.\t')).toBe('Mira B.')
    expect(cleanUsername('Mi\u0000ra\n')).toBe('Mira')
    expect(cleanUsername(undefined)).toBe('')
  })

  it('removes what cannot be seen, as two names would look the same', () => {
    for (const name of ['Mi\u200bra', 'Mira\u2060', '\u202eMira', 'Mir\u00ada', 'Mira\u200d']) expect(cleanUsername(name)).toBe('Mira')
    // Another way to write the same letter.
    expect(cleanUsername('Jo\u0308rg')).toBe('J\u00f6rg')
    // One emoji that is made of several.
    expect(cleanUsername('👩\u200d💻 👨🏽\u200d🚀 ❤️\u200d🔥')).toBe('👩\u200d💻 👨🏽\u200d🚀 ❤️\u200d🔥')
  })

  it.each(['', '\u200b', '\u00ad\u2060'])('refuses a name without anything to see: "%s"', (name) => {
    expect(usernameProblem(name)).toBe('Enter a username.')
  })

  it('allows 30 characters', () => {
    expect(usernameProblem('x')).toBeUndefined()
    expect(usernameProblem('x'.repeat(30))).toBeUndefined()
    expect(usernameProblem('😀'.repeat(30))).toBeUndefined()
    expect(usernameProblem('x'.repeat(31))).toBe('Use at most 30 characters.')
  })
})

describe('password rules', () => {
  it('needs 8 characters and nothing else', () => {
    expect(passwordProblem('')).toBe('Use at least 8 characters.')
    expect(passwordProblem('1234567')).toBe('Use at least 8 characters.')
    expect(passwordProblem('😀'.repeat(7))).toBe('Use at least 8 characters.')
    expect(passwordProblem('12345678')).toBeUndefined()
    expect(passwordProblem('        ')).toBeUndefined()
  })

  it('has a generous limit', () => {
    expect(passwordProblem('x'.repeat(1000))).toBeUndefined()
    expect(passwordProblem('x'.repeat(1001))).toBe('Use at most 1000 characters.')
  })
})

describe('userFields', () => {
  it('leaves out the password, and the picture, which would be loaded with every call', () => {
    expect(Object.values(userFields)).not.toContain(users.passwordHash)
    expect(Object.values(userFields)).not.toContain(users.picture)
  })
})

describe('createAccount', () => {
  it('creates a normal user with a number as id', async () => {
    expect(await create('Mira')).toEqual({
      id: expect.any(Number),
      username: 'Mira',
      isAdmin: false,
      bookLanguage: 'en',
      picture: null,
    })
  })

  it('refuses a name that exists already, whatever its upper and lower case', async () => {
    await create('Mira')
    expect(await create('mIRA')).toBe('taken')
    expect(await db.$count(users)).toBe(1)
    // Accounts that were not created do not count for the limit.
    expect(await db.$count(signUps)).toBe(1)
  })

  it('allows 5 accounts per hour from the same internet connection', async () => {
    for (let i = 1; i <= 5; i++) expect(await create(`user${i}`)).toMatchObject({ username: `user${i}` })
    expect(await create('user6')).toBe('limit')
    expect(await db.$count(users)).toBe(5)
    expect(await create('user6', '203.0.113.8')).toMatchObject({ username: 'user6' })
  })

  it('counts the last 60 minutes, and forgets older addresses', async () => {
    for (let i = 1; i <= 5; i++) await create(`user${i}`)
    const age = (time: string) =>
      db.update(signUps).set({ createdAt: sql`${signUps.createdAt} - ${time}::interval` })
    await age('59 minutes')
    expect(await create('user6')).toBe('limit')
    await age('1 minute')
    expect(await create('user6')).toMatchObject({ username: 'user6' })

    await deleteOldSignUps(db)
    expect(await db.$count(signUps)).toBe(1)
    expect(await db.$count(users)).toBe(6)
  })

  it('keeps the limit when an account is deleted', async () => {
    for (let i = 1; i <= 5; i++) await create(`user${i}`)
    await db.delete(users)
    expect(await create('user6')).toBe('limit')
  })
})

describe('checkLogin', () => {
  it('finds the user with the right password, whatever the case of the name', async () => {
    const user = (await create('Mira')) as User
    expect(await checkLogin(db, 'mira', 'correct horse')).toMatchObject({ user })
    expect(await checkLogin(db, user.id, 'correct horse')).toMatchObject({ user })
  })

  it('finds nobody with a wrong name or password', async () => {
    await create('Mira')
    expect(await checkLogin(db, 'Mira', 'wrong horse')).toBeUndefined()
    expect(await checkLogin(db, 'Mirab', 'correct horse')).toBeUndefined()
    expect(await checkLogin(db, 0, 'correct horse')).toBeUndefined()
  })
})

describe('listUsers', () => {
  it('sorts all users from A to Z, whatever their upper and lower case', async () => {
    const names = ['theo', 'Zoe', 'anna', 'élodie', 'Boss', 'Änne', 'elias', 'Fritz', '1st']
    await db.insert(users).values(names.map((username) => ({ username, passwordHash: 'secret' })))
    await db.update(users).set({ isAdmin: true, picture: Buffer.from('x') }).where(eq(users.username, 'Boss'))
    const list = await listUsers(db)
    expect(list.map(({ username }) => username)).toEqual([
      '1st', 'anna', 'Änne', 'Boss', 'elias', 'élodie', 'Fritz', 'theo', 'Zoe',
    ])
    expect(list[3]).toEqual({
      id: expect.any(Number),
      username: 'Boss',
      isAdmin: true,
      bookLanguage: 'en',
      picture: expect.stringMatching(/^[0-9a-f]{32}$/),
    })
  })
})

describe('createAdmin', () => {
  const settings = { username: ' Boss ', password: 'admin horse' }
  const log = vi.fn()
  beforeEach(() => log.mockReset())

  it('creates the admin when there is none', async () => {
    await create('Mira')
    await createAdmin(db, settings, log)
    expect((await checkLogin(db, 'boss', 'admin horse'))?.user).toEqual({
      id: expect.any(Number),
      username: 'Boss',
      isAdmin: true,
      bookLanguage: 'en',
      picture: null,
    })
    // Creating it does not count for the limit.
    expect(await db.$count(signUps)).toBe(1)
  })

  it('changes nothing on later starts', async () => {
    await createAdmin(db, settings, log)
    const before = await db.select().from(users)
    await createAdmin(db, { username: 'Other', password: 'other horse' }, log)
    await createAdmin(db, {}, log)
    expect(await db.select().from(users)).toEqual(before)
    expect(log).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['ADMIN_USERNAME', {}],
    ['ADMIN_USERNAME', { username: ' ', password: 'admin horse' }],
    ['ADMIN_USERNAME', { username: 'x'.repeat(31), password: 'admin horse' }],
    ['ADMIN_PASSWORD', { username: 'Boss' }],
    ['ADMIN_PASSWORD', { username: 'Boss', password: 'secret7' }],
    // The value in .env.example, which everybody can read.
    ['ADMIN_PASSWORD', { username: 'Boss', password: 'your-admin-password' }],
  ])('only says so when %s is unusable: %o', async (setting, unusable) => {
    await createAdmin(db, unusable, log)
    expect(await db.$count(users)).toBe(0)
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(setting))
    expect(log.mock.calls[0]![0]).not.toMatch(/secret7|your-admin-password/)
  })

  it('does not turn an existing user into the admin', async () => {
    await create('Boss')
    await createAdmin(db, settings, log)
    expect(await checkLogin(db, 'Boss', 'correct horse')).toMatchObject({ user: { isAdmin: false } })
    expect(await db.$count(users)).toBe(1)
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('ADMIN_USERNAME'))
  })
})

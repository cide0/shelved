import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { solveChallenge, type Challenge } from 'altcha-lib'
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2'
import { DrizzleQueryError, sql } from 'drizzle-orm'
import pg from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import { createDatabase, createPool, type Database } from './database.ts'
import { isPassword } from './passwords.ts'
import { sessions, signUps, users } from './schema.ts'
import { createTestDatabase } from './testDatabase.ts'

// Works as always, and also counts how often a password is checked.
vi.mock('./passwords.ts', { spy: true })

let db: Database
let server: Server | undefined
let url: string

beforeAll(async () => {
  db = await createTestDatabase()
})

beforeEach(async () => {
  await db.delete(users)
  await db.delete(signUps)
})

afterEach(() => {
  vi.restoreAllMocks()
  server?.closeAllConnections()
  server?.close()
  server = undefined
})

async function start(options: Partial<Parameters<typeof createApp>[0]> = {}): Promise<void> {
  const captcha = createCaptcha({ cost: 1, maxCounter: 20 })
  const app = createApp({ db, captcha, ...options })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`
}

const get = (path: string, cookie = '') => fetch(url + path, { headers: { cookie } })

const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  fetch(url + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: url, ...headers },
    body: JSON.stringify(body),
  })

async function solveCaptcha(): Promise<string> {
  const challenge = (await (await get('/api/captcha')).json()) as Challenge
  const solution = await solveChallenge({ challenge, deriveKey })
  return Buffer.from(JSON.stringify({ challenge, solution })).toString('base64')
}

const mira = { username: 'Mira', password: 'correct horse' }

const signUp = async (fields: object = {}, headers?: Record<string, string>) =>
  post('/api/sign-up', { ...mira, captcha: await solveCaptcha(), ...fields }, headers)

/** The cookie as the browser sends it back. */
const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!

describe('without a login', () => {
  it.each([
    ['GET', '/api/status'],
    ['GET', '/api/me'],
    ['POST', '/api/logout'],
    ['GET', '/api/unknown'],
    ['DELETE', '/api/unknown'],
    ['GET', '/api'],
    ['GET', '/API/Status'],
    ['GET', '/api/login'],
    ['POST', '/api/login/more'],
    ['GET', '/api//status'],
  ])('%s %s is refused', async (method, path) => {
    await start()
    const response = await fetch(url + path, { method })
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Log in first.' })
  })

  it('a made-up or expired session is refused', async () => {
    await start()
    expect((await get('/api/status', 'shelved_session=made-up')).status).toBe(401)
    const cookie = cookieOf(await signUp())
    await db.update(sessions).set({ expiresAt: sql`now()` })
    expect((await get('/api/status', cookie)).status).toBe(401)
  })
})

describe('sign-up', () => {
  it('creates the account and logs in', async () => {
    await start()
    const response = await signUp({ username: ' Mira ' })
    expect(response.status).toBe(201)
    const user = await response.json()
    expect(user).toEqual({ id: expect.any(Number), username: 'Mira', isAdmin: false })
    expect(await (await get('/api/me', cookieOf(response))).json()).toEqual(user)
  })

  it('names everything that is missing at once, below its field', async () => {
    await start()
    const response = await post('/api/sign-up', {})
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      errors: {
        username: 'Enter a username.',
        password: 'Use at least 8 characters.',
        captcha: 'Tick the box to show that you are not a robot.',
      },
    })
    expect(await db.$count(users)).toBe(0)
  })

  it.each([{ username: { a: 1 }, password: 8, captcha: [] }, [], [mira]])(
    'refuses values that are no text: %o',
    async (body) => {
      await start()
      expect((await post('/api/sign-up', body)).status).toBe(400)
    },
  )

  it('refuses a wrong captcha', async () => {
    await start()
    const response = await signUp({ captcha: 'nonsense' })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      errors: { captcha: 'This check is no longer valid. Tick the box again.' },
    })
    expect(await db.$count(users)).toBe(0)
  })

  it('accepts a solved captcha for one account only, even at the same time', async () => {
    await start()
    const captcha = await solveCaptcha()
    const responses = await Promise.all(
      ['a', 'b', 'c'].map((username) => signUp({ username, captcha })),
    )
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 400, 400])
    expect((await signUp({ username: 'd', captcha })).status).toBe(400)
    expect(await db.$count(users)).toBe(1)
  })

  it('refuses a taken name, and lets the user try another one with the same captcha', async () => {
    await start()
    await signUp()
    const captcha = await solveCaptcha()
    const response = await signUp({ username: 'MIRA', captcha })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      errors: { username: 'This username is already taken.' },
    })
    expect((await signUp({ username: 'Mirabel', captcha })).status).toBe(201)
  })

  it('stops after 5 accounts from the same connection', async () => {
    await start()
    for (let i = 1; i <= 5; i++) {
      // Made-up addresses do not help when the app is not on Railway.
      const response = await signUp({ username: `user${i}` }, { 'x-real-ip': `203.0.113.${i}` })
      expect(response.status).toBe(201)
    }
    const response = await signUp({ username: 'user6' })
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({
      errors: {
        form: 'Too many new accounts from your internet connection. Try again in an hour.',
      },
    })
  })

  it('counts by the address that Railway reports', async () => {
    await start({ onRailway: true })
    await signUp({}, { 'x-real-ip': '203.0.113.7' })
    expect(await db.select({ network: signUps.network }).from(signUps)).toEqual([
      { network: '203.0.113.7' },
    ])
  })
})

describe('login and logout', () => {
  it('logs in with a cookie that scripts and other websites cannot use', async () => {
    await start()
    await signUp()
    const response = await post('/api/login', { username: ' mira ', password: mira.password })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ username: 'Mira' })
    const cookie = response.headers.get('set-cookie')!
    expect(cookie).toMatch(/^shelved_session=[\w-]{43}; Max-Age=2592000; Path=\/; Expires=[^;]+; HttpOnly; SameSite=Lax$/)
    expect((await get('/api/status', cookieOf(response))).status).toBe(200)
  })

  it('sends the cookie only over https on Railway', async () => {
    await start({ onRailway: true })
    expect((await signUp()).headers.get('set-cookie')).toContain('; Secure')
  })

  it('says the same for a wrong name and a wrong password', async () => {
    await start()
    await signUp()
    for (const wrong of [{ username: 'Mirabel' }, { password: 'wrong horse' }]) {
      const response = await post('/api/login', { ...mira, ...wrong })
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ errors: { password: 'Wrong username or password.' } })
      expect(response.headers.get('set-cookie')).toBeNull()
    }
  })

  it('says what is missing', async () => {
    await start()
    const response = await post('/api/login', { username: ' ' })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      errors: { username: 'Enter your username.', password: 'Enter your password.' },
    })
  })

  it('ends the session on the server', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const response = await post('/api/logout', {}, { cookie })
    expect(response.status).toBe(204)
    expect(response.headers.get('set-cookie')).toMatch(/^shelved_session=; Path=\/; Expires=Thu, 01 Jan 1970/)
    expect((await get('/api/me', cookie)).status).toBe(401)
    expect(await db.$count(sessions)).toBe(0)
  })

  it('starts the 30 days again with a visit, also in the browser', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    expect((await get('/api/me', cookie)).headers.get('set-cookie')).toBeNull()
    await db.update(sessions).set({ expiresAt: sql`now() + interval '1 day'` })
    const response = await get('/api/me', cookie)
    expect(cookieOf(response)).toBe(cookie)
    expect(response.headers.get('set-cookie')).toContain('Max-Age=2592000')
  })
})

describe('login limit', () => {
  const wrong = { username: 'Mira', password: 'wrong horse' }
  const from = (address: string) => ({ 'x-real-ip': address })
  const logIn = (fields: object = {}, headers?: Record<string, string>) =>
    post('/api/login', { ...wrong, ...fields }, headers)
  const statuses = async (count: number, fields?: object, headers?: Record<string, string>) => {
    const found: number[] = []
    for (let i = 0; i < count; i++) found.push((await logIn(fields, headers)).status)
    return found
  }
  const tenWrong = Array(10).fill(400)

  afterEach(() => vi.useRealTimers())

  it('refuses the 11th attempt for 15 minutes, also with the right password', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    expect(await statuses(10)).toEqual(tenWrong)

    vi.mocked(isPassword).mockClear()
    const response = await logIn(mira)
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({
      errors: { password: 'Too many wrong passwords. Try again in 15 minutes.' },
    })
    expect(response.headers.get('set-cookie')).toBeNull()
    expect(isPassword).not.toHaveBeenCalled()
    // Whoever is already logged in does not notice it.
    expect((await get('/api/me', cookie)).status).toBe(200)

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 14.5 * 60_000 })
    expect(await (await logIn(mira)).json()).toEqual({
      errors: { password: 'Too many wrong passwords. Try again in 1 minute.' },
    })
    vi.setSystemTime(Date.now() + 60_000)
    expect((await logIn(mira)).status).toBe(200)
  })

  it('starts again after a successful login', async () => {
    await start()
    await signUp()
    await statuses(9)
    expect((await logIn(mira)).status).toBe(200)
    expect(await statuses(11)).toEqual([...tenWrong, 429])
  })

  it('does not depend on how the name is written', async () => {
    await start()
    await signUp()
    await statuses(5, { username: 'mira' })
    await statuses(5, { username: ' MIRA ' })
    expect((await logIn(mira)).status).toBe(429)
  })

  it('is the same for a name that does not exist', async () => {
    await start()
    const answers = async (username: string) => {
      const found = []
      for (let i = 0; i < 11; i++) {
        const response = await logIn({ username })
        found.push([response.status, await response.json()])
      }
      return found
    }
    await signUp()
    expect(await answers('nobody')).toEqual(await answers('mira'))
    expect((await logIn({ username: 'NoBody' })).status).toBe(429)
  })

  it('leaves other names and other connections alone', async () => {
    await start({ onRailway: true })
    await signUp()
    await signUp({ username: 'Mirabel' })
    expect(await statuses(11, {}, from('203.0.113.7'))).toEqual([...tenWrong, 429])
    expect((await logIn({ ...mira, username: 'Mirabel' }, from('203.0.113.7'))).status).toBe(200)
    expect((await logIn(mira, from('203.0.113.8'))).status).toBe(200)
    expect((await logIn(mira, from('203.0.113.7'))).status).toBe(429)
  })

  it('lets only 10 of many simultaneous attempts through', async () => {
    await start()
    await signUp()
    vi.mocked(isPassword).mockClear()
    const responses = await Promise.all(Array.from({ length: 30 }, () => logIn()))
    const refused = responses.filter(({ status }) => status === 429)
    expect(refused).toHaveLength(20)
    expect(isPassword).toHaveBeenCalledTimes(10)
  })

  it('does not count forms with something missing', async () => {
    await start()
    await signUp()
    await statuses(11, { password: '' })
    expect((await logIn(mira)).status).toBe(200)
  })
})

describe('calls from other websites', () => {
  it.each([
    'https://example.com',
    'null',
    // Same computer, but another app.
    'http://127.0.0.1:1',
    '',
  ])('are refused when they change something: "%s"', async (origin) => {
    await start()
    const cookie = cookieOf(await signUp())
    expect((await post('/api/login', mira, { origin })).status).toBe(403)
    expect((await post('/api/logout', {}, { origin, cookie })).status).toBe(403)
    expect(await db.$count(sessions)).toBe(1)
  })

  it('are not understood as a plain form', async () => {
    await start()
    await signUp()
    const response = await fetch(`${url}/api/login`, {
      method: 'POST',
      headers: { origin: url },
      body: new URLSearchParams(mira),
    })
    expect(response.status).toBe(400)
  })
})

describe('GET /api/status', () => {
  it('reports the database as connected, and is never cached', async () => {
    await start()
    const response = await get('/api/status', cookieOf(await signUp()))
    expect(await response.json()).toEqual({ database: 'connected' })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('problems', () => {
  it('says that the database cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await start({ db: createDatabase(createPool('postgresql://127.0.0.1:1/nothing')) })
    const response = await get('/api/me', 'shelved_session=token')
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'The database cannot be reached.' })
  })

  it('logs an unexpected error without the values of the query, and does not send it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await start()
    const answer = new pg.DatabaseError('relation does not exist', 0, 'error')
    vi.spyOn(db, 'select').mockImplementation(() => {
      throw new DrizzleQueryError('select $1', ['secret-hash'], answer)
    })
    const response = await get('/api/me', 'shelved_session=token')
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Something went wrong.' })
    expect(log).toHaveBeenCalledExactlyOnceWith(answer)
  })

  it('answers unreadable JSON without details', async () => {
    await start()
    const response = await fetch(`${url}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: url },
      body: '{"password":',
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'This request is not valid.' })
  })
})

describe('the built frontend', () => {
  let frontendDir: string

  beforeAll(async () => {
    frontendDir = await mkdtemp(join(tmpdir(), 'shelved-'))
    await mkdir(join(frontendDir, 'assets'))
    await writeFile(join(frontendDir, 'index.html'), '<title>shelved</title>')
    await writeFile(join(frontendDir, 'assets/index-abc.js'), 'console.log(1)')
  })
  afterAll(() => rm(frontendDir, { recursive: true }))

  it('is served at the root and for every page address', async () => {
    await start({ frontendDir })
    for (const path of ['/', '/some/page']) {
      const response = await get(path)
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('<title>shelved</title>')
      expect(response.headers.get('cache-control')).toBe('no-cache')
    }
  })

  it('serves its files and answers missing ones with 404', async () => {
    await start({ frontendDir })
    const file = await get('/assets/index-abc.js')
    expect(await file.text()).toBe('console.log(1)')
    expect(file.headers.get('cache-control')).toContain('immutable')
    expect((await get('/assets/index-old.js')).status).toBe(404)
  })

  it('does not replace unknown API addresses', async () => {
    await start({ frontendDir })
    const response = await get('/api/unknown', cookieOf(await signUp()))
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'Not found' })
  })
})

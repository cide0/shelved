import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { request as openRequest, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import { solveChallenge, type Challenge } from 'altcha-lib'
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2'
import { DrizzleQueryError, sql } from 'drizzle-orm'
import pg from 'pg'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResetLink, User } from '../../shared/accounts.ts'
import { createAdmin } from './accounts.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import { createDatabase, createPool, type Database } from './database.ts'
import { isPassword } from './passwords.ts'
import { resetLinks, sessions, signUps, users } from './schema.ts'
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

const send = (method: string, path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url + path, {
    method,
    headers: { 'content-type': 'application/json', origin: url, ...headers },
    body: JSON.stringify(body),
  })

const post = (path: string, body: unknown = {}, headers?: Record<string, string>) =>
  send('POST', path, body, headers)

async function solveCaptcha(): Promise<string> {
  const challenge = (await (await get('/api/captcha')).json()) as Challenge
  const solution = await solveChallenge({ challenge, deriveKey })
  return Buffer.from(JSON.stringify({ challenge, solution })).toString('base64')
}

const mira = { username: 'Mira', password: 'correct horse' }

const signUp = async (fields: object = {}, headers?: Record<string, string>) =>
  post('/api/sign-up', { ...mira, captcha: await solveCaptcha(), ...fields }, headers)

const userIn = async (response: Response) => (await response.json()) as User

/** The cookie as the browser sends it back. */
const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!

describe('without a login', () => {
  it.each([
    ['GET', '/api/me'],
    ['POST', '/api/logout'],
    ['GET', '/api/unknown'],
    ['DELETE', '/api/unknown'],
    ['GET', '/api'],
    ['GET', '/API/Me'],
    ['GET', '/api/login'],
    ['POST', '/api/login/more'],
    ['GET', '/api//me'],
    ['PUT', '/api/me/username'],
    ['PUT', '/api/me/password'],
    ['PUT', '/api/me/picture'],
    ['DELETE', '/api/me'],
    ['GET', '/api/users/1/picture'],
    ['GET', '/api/reset-link'],
    ['GET', '/api/books'],
    ['POST', '/api/books'],
    ['GET', '/api/shelf'],
    ['POST', '/api/shelf/sections'],
    ['POST', '/api/shelf/tops'],
    ['GET', '/api/books/search'],
    ['GET', '/api/books/covers'],
    ['GET', '/api/books/cover'],
    ['GET', '/api/books/1/entries'],
    ['POST', '/api/books/1/notes'],
    ['GET', '/api/admin/users'],
    ['DELETE', '/api/admin/users/1'],
    ['POST', '/api/admin/users/1/reset-link'],
    ['GET', '/api/admin/unknown'],
  ])('%s %s is refused', async (method, path) => {
    await start()
    const response = await fetch(url + path, { method })
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Log in first.' })
  })

  it('a made-up or expired session is refused', async () => {
    await start()
    expect((await get('/api/me', 'shelved_session=made-up')).status).toBe(401)
    const cookie = cookieOf(await signUp())
    await db.update(sessions).set({ expiresAt: sql`now()` })
    expect((await get('/api/me', cookie)).status).toBe(401)
  })
})

describe('sign-up', () => {
  it('creates the account and logs in', async () => {
    await start()
    const response = await signUp({ username: ' Mira ' })
    expect(response.status).toBe(201)
    const user = await response.json()
    expect(user).toEqual({ id: expect.any(Number), username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' })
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
    const visit = await get('/api/me', cookieOf(response))
    expect(visit.status).toBe(200)
    expect(visit.headers.get('cache-control')).toBe('no-store')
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

describe('the language of recommended books', () => {
  it('is English at first and can be changed', async () => {
    await start()
    const response = await signUp()
    const cookie = cookieOf(response)
    expect(await userIn(response)).toMatchObject({ bookLanguage: 'en' })
    const choose = (language: unknown) => send('PUT', '/api/me/book-language', { language }, { cookie })
    expect(await (await choose('de')).json()).toMatchObject({ username: 'Mira', bookLanguage: 'de' })
    for (const language of ['fr', 'toString', null, ['en']]) expect((await choose(language)).status).toBe(400)
    expect(await (await get('/api/me', cookie)).json()).toMatchObject({ bookLanguage: 'de' })
    expect((await send('PUT', '/api/me/book-language', { language: 'en' }, {})).status).toBe(401)
  })
})

describe('changing the username', () => {
  const rename = (cookie: string, username: unknown) =>
    send('PUT', '/api/me/username', { username }, { cookie })

  it('changes it at once, also for the login', async () => {
    await start()
    const response = await signUp()
    const cookie = cookieOf(response)
    const { id } = await userIn(response)
    const answer = await rename(cookie, ' Mirabel ')
    expect(answer.status).toBe(200)
    const user = { id, username: 'Mirabel', isAdmin: false, picture: null, bookLanguage: 'en' }
    expect(await answer.json()).toEqual(user)
    expect(await (await get('/api/me', cookie)).json()).toEqual(user)
    expect((await post('/api/login', { ...mira, username: 'mirabel' })).status).toBe(200)
    expect((await post('/api/login', mira)).status).toBe(400)
    // The old name is free again.
    expect((await signUp()).status).toBe(201)
  })

  it('allows another upper and lower case, and the same name again', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    for (const username of ['mIRA', 'mIRA']) {
      expect(await (await rename(cookie, username)).json()).toMatchObject({ username })
    }
  })

  it('refuses the name of somebody else, whatever its upper and lower case', async () => {
    await start()
    await signUp({ username: 'Noah' })
    const cookie = cookieOf(await signUp())
    const response = await rename(cookie, 'nOAH')
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ errors: { username: 'This username is already taken.' } })
    expect(await (await get('/api/me', cookie)).json()).toMatchObject({ username: 'Mira' })
  })

  it.each([
    [' ', 'Enter a username.'],
    [undefined, 'Enter a username.'],
    [['Mirabel'], 'Enter a username.'],
    ['x'.repeat(21), 'Use at most 20 characters.'],
  ])('has the same rules as the sign-up: %o', async (username, problem) => {
    await start()
    const response = await rename(cookieOf(await signUp()), username)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ errors: { username: problem } })
  })
})

describe('changing the password', () => {
  const change = (cookie: string, fields: object = {}, headers = {}) => {
    const body = { currentPassword: mira.password, newPassword: 'better horse', ...fields }
    return send('PUT', '/api/me/password', body, { cookie, ...headers })
  }

  it('needs the new password from then on', async () => {
    await start()
    const response = await change(cookieOf(await signUp()))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ username: 'Mira' })
    expect((await post('/api/login', mira)).status).toBe(400)
    expect((await post('/api/login', { ...mira, password: 'better horse' })).status).toBe(200)
  })

  it('logs out all other browsers of this user, but not this one and nobody else', async () => {
    await start()
    const phone = cookieOf(await signUp())
    const desktop = cookieOf(await post('/api/login', mira))
    const noah = cookieOf(await signUp({ username: 'Noah' }))
    await change(desktop)
    const statuses = []
    for (const cookie of [phone, desktop, noah]) statuses.push((await get('/api/me', cookie)).status)
    expect(statuses).toEqual([401, 200, 200])
  })

  it('checks the login again when the rest of a call arrives late', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const body = JSON.stringify({ currentPassword: mira.password, newPassword: 'better horse' })
    const call = openRequest(`${url}/api/me/password`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'content-length': body.length, origin: url, cookie },
    })
    const status = new Promise((resolve) => call.on('response', (response) => resolve(response.resume().statusCode)))
    call.write(body.slice(0, 5))
    await new Promise((resolve) => setTimeout(resolve, 100))
    await db.delete(sessions)
    call.end(body.slice(5))
    expect(await status).toBe(401)
    expect((await post('/api/login', mira)).status).toBe(200)
  })

  it('stops the reset links from before', async () => {
    await start()
    const response = await signUp()
    const { id } = await userIn(response)
    const { token } = await linkIn(await askForLink(await logInAdmin(), id))
    expect((await change(cookieOf(response))).status).toBe(200)
    expect((await post('/api/reset-link', { token })).status).toBe(404)
  })

  it('changes nothing with a wrong current password', async () => {
    await start()
    const phone = cookieOf(await signUp())
    const cookie = cookieOf(await post('/api/login', mira))
    const response = await change(cookie, { currentPassword: 'wrong horse' })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ errors: { currentPassword: 'Wrong password.' } })
    expect((await get('/api/me', phone)).status).toBe(200)
    expect((await post('/api/login', mira)).status).toBe(200)
  })

  it('names everything that is missing at once, and does not count it as a wrong password', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    vi.mocked(isPassword).mockClear()
    for (let i = 0; i < 11; i++) {
      const response = await change(cookie, { currentPassword: '', newPassword: 'short' })
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({
        errors: {
          currentPassword: 'Enter your current password.',
          newPassword: 'Use at least 8 characters.',
        },
      })
    }
    expect(isPassword).not.toHaveBeenCalled()
    expect((await change(cookie, { newPassword: { length: 9 } })).status).toBe(400)
    expect((await change(cookie)).status).toBe(200)
  })

  it('shares the limit for wrong passwords with the login', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    for (let i = 0; i < 5; i++) {
      expect((await change(cookie, { currentPassword: 'wrong horse' })).status).toBe(400)
      expect((await post('/api/login', { ...mira, password: 'wrong horse' })).status).toBe(400)
    }
    vi.mocked(isPassword).mockClear()
    const blocked = 'Too many wrong passwords. Try again in 15 minutes.'
    const response = await change(cookie)
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ errors: { currentPassword: blocked } })
    expect(await (await post('/api/login', mira)).json()).toEqual({ errors: { password: blocked } })
    expect(isPassword).not.toHaveBeenCalled()
  })

  it('does not get new tries with a new username', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    for (let i = 0; i < 10; i++) await change(cookie, { currentPassword: 'wrong horse' })
    await send('PUT', '/api/me/username', { username: 'Mirabel' }, { cookie })
    expect((await change(cookie)).status).toBe(429)
    expect((await post('/api/login', { ...mira, username: 'Mirabel' })).status).toBe(429)
  })

  it('clears the wrong tries', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    for (let i = 0; i < 9; i++) await change(cookie, { currentPassword: 'wrong horse' })
    expect((await change(cookie, { newPassword: mira.password })).status).toBe(200)
    expect((await change(cookie, { currentPassword: 'wrong horse' })).status).toBe(400)
    expect((await change(cookie)).status).toBe(200)
  })
})

describe('profile pictures', () => {
  const draw = (background: string) =>
    sharp({ create: { width: 30, height: 20, channels: 3, background } }).png().toBuffer()
  const upload = (cookie: string, body: Buffer<ArrayBuffer>, headers: Record<string, string> = {}) =>
    fetch(`${url}/api/me/picture`, {
      method: 'PUT',
      headers: { 'content-type': 'application/octet-stream', origin: url, cookie, ...headers },
      body,
    })
  const address = ({ id, picture }: User) => `/api/users/${id}/picture?v=${picture}`

  it('saves a picture that all logged-in users can see', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const response = await upload(cookie, await draw('red'))
    expect(response.status).toBe(200)
    const user = await userIn(response)
    expect(user).toMatchObject({ username: 'Mira', picture: expect.stringMatching(/^[0-9a-f]{32}$/) })
    expect(await (await get('/api/me', cookie)).json()).toEqual(user)

    const noah = cookieOf(await signUp({ username: 'Noah' }))
    const picture = await get(address(user), noah)
    expect(picture.status).toBe(200)
    expect(picture.headers.get('content-type')).toBe('image/webp')
    expect(picture.headers.get('x-content-type-options')).toBe('nosniff')
    const file = Buffer.from(await picture.arrayBuffer())
    expect(await sharp(file).metadata()).toMatchObject({ format: 'webp', width: 256, height: 256 })

    expect((await get(address(user))).status).toBe(401)
  })

  it('replaces the old one, which has another address then', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const first = await userIn(await upload(cookie, await draw('red')))
    const second = await userIn(await upload(cookie, await draw('blue')))
    expect(second.id).toBe(first.id)
    expect(second.picture).not.toBe(first.picture)
    const picture = Buffer.from(await (await get(address(second), cookie)).arrayBuffer())
    const { dominant } = await sharp(picture).stats()
    expect(dominant.b).toBeGreaterThan(dominant.r)
  })

  it('lets browsers keep a picture, but only at its own address', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const old = await userIn(await upload(cookie, await draw('red')))
    const user = await userIn(await upload(cookie, await draw('blue')))
    const caching = async (path: string) => (await get(path, cookie)).headers.get('cache-control')
    expect(await caching(address(user))).toBe('private, max-age=31536000, immutable')
    // Otherwise the new picture would stay in the browser as the old one.
    expect(await caching(address(old))).toBe('private, no-cache')
    expect(await caching(`/api/users/${user.id}/picture`)).toBe('private, no-cache')

    const { headers } = await get(address(old), cookie)
    const again = await fetch(url + address(old), {
      // As a browser asks. Without max-age, fetch would ask for a complete answer.
      headers: { cookie, 'if-none-match': headers.get('etag')!, 'cache-control': 'max-age=0' },
    })
    expect(again.status).toBe(304)
  })

  it('answers 404 when there is no picture or no such user', async () => {
    await start()
    const response = await signUp()
    const { id } = await userIn(response)
    for (const user of [id, 999999, '99999999999999', '-1', '1.5', 'x', '%00']) {
      const answer = await get(`/api/users/${user}/picture`, cookieOf(response))
      expect([user, answer.status]).toEqual([user, 404])
      expect(answer.headers.get('cache-control')).toBe('no-store')
    }
  })

  it('refuses a file that is no picture, and keeps the old one', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const user = await userIn(await upload(cookie, await draw('red')))
    const problem = { errors: { picture: 'This file can’t be used. Choose a JPEG, PNG or WebP picture.' } }
    for (const file of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), Buffer.alloc(0)]) {
      const response = await upload(cookie, file)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual(problem)
    }
    const form = await send('PUT', '/api/me/picture', { picture: 'x' }, { cookie })
    expect(await form.json()).toEqual(problem)
    expect(await (await get('/api/me', cookie)).json()).toEqual(user)
  })

  it('refuses more than 20 MB', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const limit = 20 * 1024 * 1024
    // Not a picture either, but it was read.
    expect((await upload(cookie, Buffer.alloc(limit))).status).toBe(400)
    const response = await upload(cookie, Buffer.alloc(limit + 1))
    expect(response.status).toBe(413)
    expect(await response.json()).toEqual({
      errors: { picture: 'This file is too large. Use at most 20 MB.' },
    })
  })

  it('is refused from other websites', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    const response = await upload(cookie, await draw('red'), { origin: 'https://example.com' })
    expect(response.status).toBe(403)
  })
})

describe('deleting the own account', () => {
  const remove = (cookie: string) => send('DELETE', '/api/me', undefined, { cookie })

  it('removes the user, the picture and all logins', async () => {
    await start()
    const phone = cookieOf(await signUp())
    const cookie = cookieOf(await post('/api/login', mira))
    const noah = cookieOf(await signUp({ username: 'Noah' }))
    const response = await remove(cookie)
    expect(response.status).toBe(204)
    expect(response.headers.get('set-cookie')).toMatch(/^shelved_session=; /)
    for (const old of [phone, cookie]) expect((await get('/api/me', old)).status).toBe(401)
    expect((await get('/api/me', noah)).status).toBe(200)
    expect(await db.select({ name: users.username }).from(users)).toEqual([{ name: 'Noah' }])
    expect(await db.$count(sessions)).toBe(1)
    expect((await post('/api/login', mira)).status).toBe(400)
  })

  it('is refused for the admin', async () => {
    await start()
    const cookie = cookieOf(await signUp())
    await db.update(users).set({ isAdmin: true })
    const response = await remove(cookie)
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: 'The admin account cannot be deleted.' })
    expect((await get('/api/me', cookie)).status).toBe(200)
  })
})

const boss = { username: 'Boss', password: 'admin horse' }

async function logInAdmin(): Promise<string> {
  await createAdmin(db, boss, () => {})
  return cookieOf(await post('/api/login', boss))
}

const askForLink = (cookie: string, id: number) =>
  post(`/api/admin/users/${id}/reset-link`, {}, { cookie })
const linkIn = async (response: Response) => (await response.json()) as ResetLink

describe('admin page', () => {
  const list = async (cookie: string) =>
    (await (await get('/api/admin/users', cookie)).json()) as User[]
  const remove = (cookie: string, id: unknown) =>
    send('DELETE', `/api/admin/users/${id}`, undefined, { cookie })

  it.each([
    ['GET', '/api/admin/users'],
    ['GET', '/API/Admin/Users/'],
    ['DELETE', '/api/admin/users/ID'],
    ['POST', '/api/admin/users/ID/reset-link'],
    // A later call is refused too, before anybody thinks of it.
    ['GET', '/api/admin'],
    ['PUT', '/api/admin/unknown'],
  ])('%s %s is refused for a normal user', async (method, path) => {
    await start()
    await logInAdmin()
    await signUp({ username: 'Noah' })
    const response = await signUp()
    // Their own account, which they could delete in the settings.
    const { id } = await userIn(response)
    const answer = await fetch(url + path.replace('ID', `${id}`), {
      method,
      headers: { cookie: cookieOf(response), origin: url },
    })
    expect(answer.status).toBe(403)
    expect(await answer.json()).toEqual({ error: 'Only the admin can do this.' })
    expect(await db.$count(users)).toBe(3)
    expect(await db.$count(resetLinks)).toBe(0)
  })

  it('lists all users with what may leave the backend', async () => {
    await start()
    const cookie = await logInAdmin()
    const { id } = await userIn(await signUp({ username: 'anna' }))
    expect(await list(cookie)).toEqual([
      { id, username: 'anna', isAdmin: false, picture: null, bookLanguage: 'en' },
      { id: expect.any(Number), username: 'Boss', isAdmin: true, picture: null, bookLanguage: 'en' },
    ])
  })

  it('deletes a user with their logins', async () => {
    await start()
    const cookie = await logInAdmin()
    const response = await signUp()
    await signUp({ username: 'Noah' })
    const { id } = await userIn(response)
    expect((await remove(cookie, id)).status).toBe(204)
    expect((await list(cookie)).map(({ username }) => username)).toEqual(['Boss', 'Noah'])
    expect((await get('/api/me', cookieOf(response))).status).toBe(401)
    expect((await post('/api/login', mira)).status).toBe(400)
    // Deleted in another tab, for example. The user is gone, just as wanted.
    expect((await remove(cookie, id)).status).toBe(204)
    expect((await remove(cookie, 999999)).status).toBe(204)
  })

  it('does not delete the admin', async () => {
    await start()
    const cookie = await logInAdmin()
    const [admin] = await list(cookie)
    const response = await remove(cookie, admin!.id)
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: 'The admin account cannot be deleted.' })
    expect(await list(cookie)).toEqual([admin])
  })

  it('does not know users without a number', async () => {
    await start()
    const cookie = await logInAdmin()
    for (const id of ['x', '-1', '1.5', '99999999999999', '%00']) {
      expect([id, (await remove(cookie, id)).status]).toEqual([id, 404])
    }
    expect((await get('/api/admin/unknown', cookie)).status).toBe(404)
  })

  it('creates reset links, and says when one replaced an older one', async () => {
    await start()
    const cookie = await logInAdmin()
    const { id } = await userIn(await signUp())
    const first = await askForLink(cookie, id)
    expect(first.status).toBe(200)
    const link = await linkIn(first)
    expect(link).toEqual({ token: expect.stringMatching(/^[\w-]{43}$/), replaced: false })
    expect(await linkIn(await askForLink(cookie, id))).toMatchObject({ replaced: true })
    expect((await post('/api/reset-link', { token: link.token })).status).toBe(404)
  })

  it('creates no link for a user who is already gone', async () => {
    await start()
    const response = await askForLink(await logInAdmin(), 999999)
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ errors: { form: 'This account no longer exists.' } })
  })
})

describe('reset links', () => {
  const open = (token: unknown) => post('/api/reset-link', { token })
  const save = (token: string, password = 'better horse') =>
    post('/api/reset-password', { token, password })
  const noLongerWorks = { errors: { link: 'This link no longer works.' } }

  async function createLink(): Promise<{ cookie: string; token: string; id: number }> {
    const response = await signUp()
    const { id } = await userIn(response)
    const { token } = await linkIn(await askForLink(await logInAdmin(), id))
    return { cookie: cookieOf(response), token, id }
  }

  it('say only the username, and set the password without logging in', async () => {
    await start()
    const { token, cookie } = await createLink()
    for (let i = 0; i < 2; i++) {
      const response = await open(token)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ username: 'Mira' })
      expect(response.headers.get('cache-control')).toBe('no-store')
    }
    // Nothing has changed until then.
    expect((await get('/api/me', cookie)).status).toBe(200)
    expect((await post('/api/login', mira)).status).toBe(200)

    const response = await save(token)
    expect(response.status).toBe(204)
    expect(response.headers.get('set-cookie')).toBeNull()
    expect((await get('/api/me', cookie)).status).toBe(401)
    expect((await post('/api/login', mira)).status).toBe(400)
    expect((await post('/api/login', { ...mira, password: 'better horse' })).status).toBe(200)
  })

  it('look the same whether they are used, replaced, too old or made up', async () => {
    await start()
    const { token: replaced, id } = await createLink()
    const admin = await logInAdmin()
    const { token: old } = await linkIn(await askForLink(admin, id))
    await db.update(resetLinks).set({ expiresAt: sql`now()` })
    const { id: noah } = await userIn(await signUp({ username: 'Noah' }))
    const { token: used } = await linkIn(await askForLink(admin, noah))
    await save(used)
    for (const token of [used, replaced, old, 'made-up', '', undefined, { a: 1 }]) {
      for (const response of [await open(token), await save(token as string)]) {
        expect(response.status).toBe(404)
        expect(await response.json()).toEqual(noLongerWorks)
      }
    }
    expect((await post('/api/login', mira)).status).toBe(200)
  })

  it('have the same rules for the password as the sign-up, and are not used up by a wrong one', async () => {
    await start()
    const { token } = await createLink()
    for (const [password, problem] of [
      ['1234567', 'Use at least 8 characters.'],
      ['x'.repeat(1001), 'Use at most 1000 characters.'],
    ]) {
      const response = await save(token, password)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ errors: { newPassword: problem } })
    }
    expect((await save(token)).status).toBe(204)
  })

  it('let one of many simultaneous tries through', async () => {
    await start()
    const { token } = await createLink()
    const passwords = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(8))
    const responses = await Promise.all(passwords.map((password) => save(token, password)))
    expect(responses.map(({ status }) => status).sort()).toEqual([204, 404, 404, 404])
  })

  it('end the block for wrong passwords', async () => {
    await start()
    const { token } = await createLink()
    for (let i = 0; i < 10; i++) await post('/api/login', { ...mira, password: 'wrong horse' })
    expect((await post('/api/login', mira)).status).toBe(429)
    await save(token)
    expect((await post('/api/login', { ...mira, password: 'better horse' })).status).toBe(200)
  })

  it('leave the login of somebody else in the same browser alone', async () => {
    await start()
    const { token } = await createLink()
    const admin = await logInAdmin()
    expect((await post('/api/reset-link', { token }, { cookie: admin })).status).toBe(200)
    const body = { token, password: 'better horse' }
    const response = await post('/api/reset-password', body, { cookie: admin })
    expect(response.status).toBe(204)
    expect(response.headers.get('set-cookie')).toBeNull()
    expect(await (await get('/api/me', admin)).json()).toMatchObject({ username: 'Boss' })
  })

  it('also work for the admin', async () => {
    await start()
    const cookie = await logInAdmin()
    const { id } = await userIn(await get('/api/me', cookie))
    const { token } = await linkIn(await askForLink(cookie, id))
    expect((await save(token)).status).toBe(204)
    expect((await get('/api/me', cookie)).status).toBe(401)
    expect((await post('/api/login', { ...boss, password: 'better horse' })).status).toBe(200)
  })
})

it('no other website can show the app in a frame, and no browser guesses what a file is', async () => {
  await start()
  const { headers } = await get('/api/captcha')
  expect(headers.get('content-security-policy')).toBe("frame-ancestors 'self'")
  expect(headers.get('x-content-type-options')).toBe('nosniff')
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

  it('does not log the token of a reset link', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await start()
    const error = new DrizzleQueryError('select $1', ['secret-hash'], new Error('no space left'))
    vi.spyOn(db, 'select').mockImplementation(() => {
      throw error
    })
    const response = await post('/api/reset-link', { token: 'secret-token' })
    expect(await response.text()).not.toContain('secret')
    expect(log).toHaveBeenCalledOnce()
    expect(inspect(log.mock.calls)).not.toContain('secret')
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

import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { friendRequests, friendships, notifications, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string; person: { id: number; username: string; picture: null } }
let jonas: typeof mira
let leni: typeof mira

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  const { id } = user!
  const cookie = `shelved_session=${await createSession(db, id)}`
  return { id, cookie, person: { id, username, picture: null } }
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('mira')
  jonas = await createUser('jonas')
  leni = await createUser('Leni')
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterEach(() => {
  vi.useRealTimers()
  server.closeAllConnections()
  server.close()
})

async function send(who: typeof mira, method: string, path: string, fields?: object) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: fields && JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}
const codeOf = async (who: typeof mira): Promise<string> => (await send(who, 'GET', 'friends')).body.code
const friendsOf = async (who: typeof mira) => (await send(who, 'GET', 'friends')).body.friends
const enter = (who: typeof mira, code: string) => send(who, 'POST', 'friends/requests', { code })
const ask = async (who: typeof mira, other: typeof mira) => enter(who, await codeOf(other))
const accept = (who: typeof mira, from: typeof mira) => send(who, 'POST', `friends/requests/${from.id}/accept`)
const decline = (who: typeof mira, from: typeof mira) => send(who, 'DELETE', `friends/requests/${from.id}`)
const listOf = async (who: typeof mira) => (await send(who, 'GET', 'notifications')).body
const countOf = async (who: typeof mira) => (await send(who, 'GET', 'notifications/count')).body.count
const wrong = (status: number, code: string) => ({ status, body: { errors: { code } } })

const request = (from: typeof mira) => ({
  id: expect.any(Number),
  kind: 'friend_request',
  person: from.person,
  bookTitle: null,
  borrowRequest: null,
  quoteOff: null,
  isNew: true,
})
const accepted = (by: typeof mira) => ({ ...request(by), kind: 'friend_accepted' })

describe('friend codes', () => {
  it('are easy to read, and everybody has another one', async () => {
    const codes = [await codeOf(mira), await codeOf(jonas), await codeOf(leni)]
    for (const code of codes) expect(code).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
    expect(new Set(codes).size).toBe(3)
    expect(await codeOf(mira)).toBe(codes[0])
  })

  it('work in upper and lower case, with spaces and without the hyphen', async () => {
    const code = await codeOf(jonas)
    const typed = ` ${code.toLowerCase().replace('-', ' ')} `
    expect(await enter(mira, typed)).toEqual({ status: 200, body: { username: 'jonas', areFriends: false } })
    expect(await enter(leni, code.replace('-', '\u2013'))).toMatchObject({ status: 200 })
  })

  it('stop working when there is a new one, but requests stay', async () => {
    const old = await codeOf(jonas)
    await enter(mira, old)
    const { status, body } = await send(jonas, 'POST', 'friends/code')
    expect(status).toBe(200)
    expect(body.code).not.toBe(old)
    expect(await codeOf(jonas)).toBe(body.code)
    expect(await enter(leni, old)).toEqual(wrong(404, 'Nobody has this friend code.'))
    expect((await enter(leni, body.code)).status).toBe(200)
    expect(await listOf(jonas)).toEqual([request(leni), request(mira)])
  })

  it('are refused when they are wrong', async () => {
    expect(await enter(mira, ' - ')).toEqual(wrong(400, 'Enter a friend code.'))
    expect(await send(mira, 'POST', 'friends/requests', { code: ['x'] })).toEqual(wrong(400, 'Enter a friend code.'))
    expect(await enter(mira, 'K7M4-2QXPP')).toEqual(wrong(404, 'Nobody has this friend code.'))
    expect(await enter(mira, '\u0000')).toEqual(wrong(404, 'Nobody has this friend code.'))
    expect(await ask(mira, mira)).toEqual(wrong(409, 'This is your own code.'))
    await ask(mira, jonas)
    expect(await ask(mira, jonas)).toEqual(wrong(409, 'You have already asked jonas.'))
    await accept(jonas, mira)
    expect(await ask(mira, jonas)).toEqual(wrong(409, 'You and jonas are already friends.'))
    expect(await ask(jonas, mira)).toEqual(wrong(409, 'You and mira are already friends.'))
  })

  it('cannot be guessed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const right = await codeOf(jonas)
    for (let i = 0; i < 9; i++) expect((await enter(mira, `AAAA-AAA${i}`)).status).toBe(404)
    // Right codes don't count, but they don't allow new tries either.
    expect((await enter(mira, right)).status).toBe(200)
    expect((await enter(mira, right)).status).toBe(409)
    expect((await enter(mira, 'AAAA-AAAA')).status).toBe(404)
    const blocked = wrong(429, 'Too many wrong codes. Try again in 15 minutes.')
    expect(await enter(mira, 'AAAA-AAAA')).toEqual(blocked)
    expect(await ask(mira, leni)).toEqual(blocked)
    expect((await enter(leni, right)).status).toBe(200)
    vi.setSystemTime(Date.now() + 15 * 60_000)
    expect((await ask(mira, leni)).status).toBe(200)
  })
})

describe('friend requests', () => {
  it('make both friends when they are accepted, and tell the one who asked', async () => {
    await ask(mira, jonas)
    expect(await listOf(jonas)).toEqual([request(mira)])
    expect(await listOf(mira)).toEqual([])
    expect(await friendsOf(mira)).toEqual([])
    expect((await accept(jonas, mira)).status).toBe(204)
    expect(await friendsOf(mira)).toEqual([jonas.person])
    expect(await friendsOf(jonas)).toEqual([mira.person])
    expect(await listOf(jonas)).toEqual([])
    expect(await listOf(mira)).toEqual([accepted(jonas)])
  })

  it('disappear without a trace when they are declined, and can be sent again', async () => {
    await ask(mira, jonas)
    expect((await decline(jonas, mira)).status).toBe(204)
    expect((await decline(jonas, mira)).status).toBe(204)
    expect([await listOf(mira), await listOf(jonas), await friendsOf(mira)]).toEqual([[], [], []])
    const gone = { status: 404, body: { errors: { request: 'This request no longer exists.' } } }
    expect(await accept(jonas, mira)).toEqual(gone)
    expect((await ask(mira, jonas)).status).toBe(200)
    expect(await listOf(jonas)).toEqual([request(mira)])
  })

  it('make both friends at once when the other one has already asked', async () => {
    await ask(mira, jonas)
    expect(await ask(jonas, mira)).toEqual({ status: 200, body: { username: 'mira', areFriends: true } })
    expect(await friendsOf(jonas)).toEqual([mira.person])
    expect(await listOf(jonas)).toEqual([])
    expect(await listOf(mira)).toEqual([accepted(jonas)])
  })

  it('end cleanly when everything happens at the same time', async () => {
    const codes = [await codeOf(mira), await codeOf(jonas)] as const
    const both = await Promise.all([enter(mira, codes[1]), enter(jonas, codes[0]), enter(mira, codes[1])])
    expect(both.map(({ status }) => status).filter((status) => status !== 409)).toEqual([200, 200])
    expect(await db.$count(friendships)).toBe(1)
    expect(await db.$count(friendRequests)).toBe(0)

    await ask(leni, mira)
    const twice = await Promise.all([accept(mira, leni), accept(mira, leni), accept(mira, leni)])
    expect(twice.map(({ status }) => status)).toEqual([204, 204, 204])
    expect(await db.$count(friendships)).toBe(2)
    expect(await listOf(leni)).toEqual([accepted(mira)])
  })

  it('can only be answered by the one who was asked', async () => {
    await ask(mira, jonas)
    expect((await accept(mira, jonas)).status).toBe(404)
    expect((await accept(leni, mira)).status).toBe(404)
    expect((await accept(mira, mira)).status).toBe(404)
    expect((await send(mira, 'POST', 'friends/requests/x/accept')).status).toBe(404)
    expect((await send(mira, 'POST', 'friends/requests/2147483647/accept')).status).toBe(404)
    await decline(mira, jonas)
    await decline(leni, mira)
    expect(await listOf(jonas)).toEqual([request(mira)])
    expect(await db.$count(friendships)).toBe(0)
  })
})

describe('friends', () => {
  it('are sorted from A to Z, without anything else about them', async () => {
    for (const other of [mira, leni]) {
      await ask(jonas, other)
      await accept(other, jonas)
    }
    expect((await send(jonas, 'GET', 'friends')).body).toEqual({
      code: await codeOf(jonas),
      friends: [leni.person, mira.person],
    })
  })

  it('can be removed by both without a notification, and become friends again', async () => {
    for (const remover of [jonas, mira]) {
      await ask(mira, jonas)
      await accept(jonas, mira)
      await db.delete(notifications)
      const other = remover === mira ? jonas : mira
      expect((await send(remover, 'DELETE', `friends/${other.id}`)).status).toBe(204)
      expect((await send(remover, 'DELETE', `friends/${other.id}`)).status).toBe(204)
      expect([await friendsOf(mira), await friendsOf(jonas)]).toEqual([[], []])
      expect([await listOf(mira), await listOf(jonas)]).toEqual([[], []])
    }
  })

  it('leave the friendships of others alone', async () => {
    await ask(mira, jonas)
    await accept(jonas, mira)
    await send(leni, 'DELETE', `friends/${jonas.id}`)
    expect(await friendsOf(mira)).toEqual([jonas.person])
  })
})

describe('notifications', () => {
  it('are new until they were loaded and seen', async () => {
    await ask(mira, jonas)
    expect(await countOf(jonas)).toBe(1)
    const [first] = await listOf(jonas)
    // Arrives while the list is open.
    await ask(leni, jonas)
    expect(await send(jonas, 'POST', 'notifications/seen', { ids: [first.id] })).toEqual({ status: 200, body: { count: 1 } })
    expect((await listOf(jonas)).map(({ isNew }: { isNew: boolean }) => isNew)).toEqual([true, false])
  })

  it('can only be marked by the one who got them', async () => {
    await ask(mira, jonas)
    const [first] = await listOf(jonas)
    await send(leni, 'POST', 'notifications/seen', { ids: [first.id] })
    expect(await countOf(jonas)).toBe(1)
    for (const ids of [undefined, 'x', ['1'], [1.5], [2 ** 31]]) {
      expect((await send(jonas, 'POST', 'notifications/seen', { ids })).status).toBe(400)
    }
  })

  it('keep the latest 100 and all open requests', async () => {
    await ask(leni, jonas)
    const many = Array.from({ length: 105 }, () => ({ userId: jonas.id, kind: 'friend_accepted' as const, personId: mira.id }))
    await db.insert(notifications).values([...many, { ...many[0]!, userId: mira.id }])
    await ask(mira, jonas)
    const list = await listOf(jonas)
    expect(list).toHaveLength(101)
    expect(list[0]).toEqual(request(mira))
    expect(list.at(-1)).toEqual(request(leni))
    expect(await listOf(mira)).toHaveLength(1)
  })

  it('disappear with the account, like requests and friendships', async () => {
    await ask(mira, jonas)
    await accept(jonas, mira)
    await ask(jonas, leni)
    await deleteUser(db, jonas.id)
    expect([await listOf(mira), await listOf(leni), await friendsOf(mira)]).toEqual([[], [], []])
    expect(await db.$count(friendRequests, eq(friendRequests.fromId, jonas.id))).toBe(0)
  })
})

import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyDesign, type Design } from '../../shared/designs.ts'
import { patternById } from '../../shared/patterns.ts'
import { prices } from '../../shared/shop.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { books, covers, friendships, loans, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
let jonas: typeof mira

async function createUser(username: string, coins = 100_000) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x', coins }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterEach(() => {
  server.closeAllConnections()
  server.close()
})

async function send(who: typeof mira | undefined, method: string, path: string, fields?: object) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, ...(who && { cookie: who.cookie }) },
    body: fields && JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}

const coinsOf = async (who: typeof mira) => (await send(who, 'GET', 'me/coins')).body.coins
const setCoins = (who: typeof mira, coins: number) => db.update(users).set({ coins }).where(eq(users.id, who.id))
const collection = async (who = mira) => (await send(who, 'GET', 'covers')).body
const unbox = async (who = mira) => (await send(who, 'POST', 'covers')).body.cover as { id: number; pattern: string }
const design: Design = {
  ...emptyDesign(),
  spine: { base: '#F5E6B8', items: [{ id: 'fish', a: '#F26B3A', b: '#12344D', x: 20, y: 30, s: 0.72, r: -90 }] },
  font: 'caveat',
}
const make = async (who = mira) =>
  (await send(who, 'POST', 'covers/designs', { design })).body.cover as { id: number; design: Design }
const wear = (book: number, cover: unknown, who = mira) => send(who, 'PUT', `books/${book}/cover`, { cover })

const form = {
  title: 'Momo', author: 'Michael Ende', isbn: '', pages: '300', googleId: null,
  owned: true, timesRead: 0, rating: null, comment: '',
}
const add = async (more: object = {}, who = mira) => (await send(who, 'POST', 'books', { ...form, ...more })).body
const shelf = async (who = mira, path = 'books') => {
  const { body } = await send(who, 'GET', path)
  return (body.books ?? body) as { id: number; title: string; cover?: object }[]
}
const coverOn = async (book: number, who = mira, path = 'books') =>
  (await shelf(who, path)).find(({ id }) => id === book)?.cover

const befriend = () => db.insert(friendships).values({ firstId: mira.id, secondId: jonas.id })
const lend = (book: number) => db.insert(loans).values({ bookId: book, borrowerId: jonas.id })

describe('unboxing', () => {
  it('takes 1,000 coins and puts a random pattern into the collection', async () => {
    await setCoins(mira, 2500)
    const { status, body } = await send(mira, 'POST', 'covers')
    expect(status).toBe(201)
    expect(body).toEqual({ cover: { id: expect.any(Number), pattern: expect.any(String), book: null }, coins: 1500 })
    expect(patternById(body.cover.pattern)).toBeDefined()
    expect(await collection()).toEqual([body.cover])
    expect(await coinsOf(mira)).toBe(1500)
    expect(await collection(jonas)).toEqual([])
  })

  it('needs enough coins, and takes none otherwise', async () => {
    await setCoins(mira, 999)
    expect(await send(mira, 'POST', 'covers')).toEqual({
      status: 409,
      body: { errors: { form: 'You don’t have enough coins.' } },
    })
    expect(await coinsOf(mira)).toBe(999)
    expect(await collection()).toEqual([])
    await setCoins(mira, 1000)
    expect((await send(mira, 'POST', 'covers')).body.coins).toBe(0)
  })

  it('lets the browser choose neither the pattern nor the price', async () => {
    const wanted = 'mushrooms-forest-3'
    const { body } = await send(mira, 'POST', 'covers', { pattern: wanted, id: wanted, price: 0, coins: 9_999_999 })
    // One in 6,048 would be allowed.
    expect(body.cover.pattern).not.toBe(wanted)
    expect(body.coins).toBe(100_000 - prices.cover)
  })

  it('never gives the same pattern twice, and lists the newest first', async () => {
    const ids: number[] = []
    for (let i = 0; i < 12; i++) ids.unshift((await unbox()).id)
    const list = await collection()
    expect(list.map(({ id }: { id: number }) => id)).toEqual(ids)
    expect(new Set(list.map(({ pattern }: { pattern: string }) => pattern)).size).toBe(12)
  })

  it('needs a login', async () => {
    expect((await send(undefined, 'POST', 'covers')).status).toBe(401)
    expect((await send(undefined, 'GET', 'covers')).status).toBe(401)
  })
})

describe('a cover on a book', () => {
  it('shows on the shelf and in the collection, and keeps the original one', async () => {
    const { id } = await add()
    await db.update(books).set({ coverUrl: 'https://covers.example/1.jpg' })
    const cover = await unbox()
    const { status, body } = await wear(id, cover.id)
    expect(status).toBe(200)
    expect(body).toMatchObject({ id, title: 'Momo', coverUrl: 'https://covers.example/1.jpg', cover: { id: cover.id, pattern: cover.pattern } })
    expect(await coverOn(id)).toEqual({ id: cover.id, pattern: cover.pattern })
    expect(await collection()).toEqual([{ id: cover.id, pattern: cover.pattern, book: { id, title: 'Momo' } }])

    const { body: original } = await wear(id, null)
    expect(original).not.toHaveProperty('cover')
    expect(original).toMatchObject({ coverUrl: 'https://covers.example/1.jpg', spineColor: body.spineColor })
    expect((await collection())[0].book).toBeNull()
    expect(await coinsOf(mira)).toBe(100_000 + 500 - 1000)
  })

  it('moves to another book, which frees the first one', async () => {
    const [momo, krabat] = [await add(), await add({ title: 'Krabat' })]
    const [red, blue] = [await unbox(), await unbox()]
    await wear(momo.id, red.id)
    await wear(krabat.id, blue.id)
    await wear(krabat.id, red.id)
    expect(await coverOn(momo.id)).toBeUndefined()
    expect(await coverOn(krabat.id)).toEqual({ id: red.id, pattern: red.pattern })
    expect(await collection()).toMatchObject([{ id: blue.id, book: null }, { id: red.id, book: { title: 'Krabat' } }])
  })

  it('stays when the book is edited or moved', async () => {
    const { id } = await add()
    const cover = await unbox()
    await wear(id, cover.id)
    const { body } = await send(mira, 'PUT', `books/${id}`, { ...form, title: 'Momo!', pages: '500' })
    expect(body.cover).toEqual({ id: cover.id, pattern: cover.pattern })
    await lend(id)
    expect((await send(mira, 'PUT', `books/${id}`, form)).body).toMatchObject({ cover: { id: cover.id }, loan: { kind: 'lent' } })
  })

  it('goes back into the collection when the book is deleted', async () => {
    const { id } = await add()
    const cover = await unbox()
    await wear(id, cover.id)
    expect((await send(mira, 'DELETE', `books/${id}`)).status).toBe(204)
    expect(await collection()).toEqual([{ id: cover.id, pattern: cover.pattern, book: null }])
  })

  it('can’t be one of somebody else, or on a book of somebody else', async () => {
    const [own, theirs] = [await add(), await add({}, jonas)]
    const [cover, theirCover] = [await unbox(), await unbox(jonas)]
    await befriend()
    for (const [book, id] of [[own.id, theirCover.id], [theirs.id, cover.id], [theirs.id, null], [999_999, cover.id], [own.id, 999_999]]) {
      expect(await wear(book, id)).toEqual({
        status: 404,
        body: { errors: { form: 'This book or cover is no longer there.' } },
      })
    }
    expect((await wear('x' as never, cover.id)).status).toBe(404)
    expect(await coverOn(own.id)).toBeUndefined()
  })

  it.each([undefined, 'mushrooms-forest-3', 0, 1.5, {}, []])('refuses %j instead of a cover', async (cover) => {
    const { id } = await add()
    expect((await wear(id, cover)).status).toBe(400)
  })

  it('can be seen by friends and the borrower, who can’t change it', async () => {
    const { id } = await add()
    const cover = await unbox()
    await wear(id, cover.id)
    await befriend()
    expect(await coverOn(id, jonas, `shelves/${mira.id}`)).toEqual({ id: cover.id, pattern: cover.pattern })
    await lend(id)
    expect(await coverOn(id, jonas)).toEqual({ id: cover.id, pattern: cover.pattern })
    const { body } = await send(jonas, 'PUT', `books/${id}/opinion`, { timesRead: 1, rating: 4, comment: '' })
    expect(body.cover).toEqual({ id: cover.id, pattern: cover.pattern })
    expect((await wear(id, (await unbox(jonas)).id, jonas)).status).toBe(404)
    expect((await wear(id, null, jonas)).status).toBe(404)
    // The owner still can.
    expect((await wear(id, null)).body).toMatchObject({ loan: { kind: 'lent', person: { username: 'Jonas' } } })
  })

  it('stays with the owner when the book is given back, and the copy has the original one', async () => {
    const { id } = await add()
    const cover = await unbox()
    await wear(id, cover.id)
    await befriend()
    await lend(id)
    const { body: copy } = await send(jonas, 'POST', `borrowing/books/${id}/return`, { borrower: jonas.id })
    expect(copy.returnedFrom).toBe(id)
    expect(copy).not.toHaveProperty('cover')
    expect(await coverOn(id)).toEqual({ id: cover.id, pattern: cover.pattern })
    const own = await unbox(jonas)
    // Not while the question about the copy is open.
    expect((await wear(copy.id, own.id, jonas)).status).toBe(404)
    await send(jonas, 'PUT', `borrowing/returned/${copy.id}`)
    expect((await wear(copy.id, own.id, jonas)).status).toBe(200)
  })

  it('is deleted together with the account', async () => {
    await wear((await add()).id, (await unbox()).id)
    await unbox(jonas)
    await deleteUser(db, mira.id)
    expect(await db.select({ owner: covers.ownerId }).from(covers)).toEqual([{ owner: jonas.id }])
  })
})

describe('adding a book with an unboxed cover', () => {
  it('puts the cover on it at once', async () => {
    const cover = await unbox()
    const book = await add({ cover: cover.id })
    expect(book.cover).toEqual({ id: cover.id, pattern: cover.pattern })
    expect(await coverOn(book.id)).toEqual(book.cover)
  })

  it('works without one, and also if there is no such cover', async () => {
    const theirs = await unbox(jonas)
    for (const cover of [undefined, null, theirs.id, 999_999]) {
      const book = await add({ cover })
      expect(book.title).toBe('Momo')
      expect(book).not.toHaveProperty('cover')
    }
    expect(await collection(jonas)).toMatchObject([{ id: theirs.id, book: null }])
    expect((await send(mira, 'POST', 'books', { ...form, cover: 'x' })).status).toBe(400)
  })
})

describe('making a cover', () => {
  it('takes 2,500 coins and puts it into the collection', async () => {
    await setCoins(mira, 3000)
    const { status, body } = await send(mira, 'POST', 'covers/designs', { design })
    expect(status).toBe(201)
    expect(body).toEqual({ cover: { id: expect.any(Number), design, book: null }, coins: 500 })
    expect(await collection()).toEqual([body.cover])
    expect(await coinsOf(mira)).toBe(500)
    expect(await collection(jonas)).toEqual([])
  })

  it('needs enough coins, and takes none otherwise', async () => {
    await setCoins(mira, 2499)
    expect(await send(mira, 'POST', 'covers/designs', { design })).toEqual({
      status: 409,
      body: { errors: { form: 'You don’t have enough coins.' } },
    })
    expect(await coinsOf(mira)).toBe(2499)
    expect(await collection()).toEqual([])
  })

  it('refuses a design with something wrong in it, and takes nothing', async () => {
    const wrong = { ...design, front: { base: 'url(https://evil.example)', items: [] } }
    for (const fields of [{ design: wrong }, { design: null }, {}, design]) {
      const { status, body } = await send(mira, 'POST', 'covers/designs', fields)
      expect([status, body]).toEqual([400, { errors: { form: 'This request is not valid.' } }])
    }
    expect(await coinsOf(mira)).toBe(100_000)
    expect(await collection()).toEqual([])
  })

  it('saves nothing but the design itself', async () => {
    const more = { ...design, title: 'Momo', front: { ...design.front, script: 'alert(1)' } }
    await send(mira, 'POST', 'covers/designs', { design: more, id: 5, price: 0, pattern: 'mushrooms-forest-3', ownerId: jonas.id })
    expect(await db.select().from(covers)).toEqual([
      { id: expect.any(Number), ownerId: mira.id, pattern: null, design, bookId: null },
    ])
  })

  it('can be done again with the same design, and needs a login', async () => {
    const [first, second] = [await make(), await make()]
    expect(second.id).not.toBe(first.id)
    expect(await collection()).toHaveLength(2)
    expect((await send(undefined, 'POST', 'covers/designs', { design })).status).toBe(401)
  })

  it('does not count as unboxing', async () => {
    const own = await make()
    const unboxed = await unbox()
    expect(unboxed).toEqual({ id: expect.any(Number), pattern: expect.any(String), book: null })
    expect(await collection()).toEqual([unboxed, { ...own, book: null }])
  })
})

describe('an own cover', () => {
  it('works like an unboxed one: it moves for free, and stays when its book is deleted', async () => {
    const [momo, krabat] = [await add(), await add({ title: 'Krabat' })]
    const { id, design } = await make()
    expect((await wear(momo.id, id)).body.cover).toEqual({ id, design })
    expect((await wear(krabat.id, id)).body.cover).toEqual({ id, design })
    expect(await coverOn(momo.id)).toBeUndefined()
    expect(await coverOn(krabat.id)).toEqual({ id, design })
    expect((await send(mira, 'PUT', `books/${krabat.id}`, { ...form, title: 'Krabat!' })).body.cover).toEqual({ id, design })
    expect(await coinsOf(mira)).toBe(100_000 + 2 * 500 - 2500)

    expect((await wear(krabat.id, null)).body).not.toHaveProperty('cover')
    await wear(krabat.id, id)
    await send(mira, 'DELETE', `books/${krabat.id}`)
    expect(await collection()).toEqual([{ id, design, book: null }])
  })

  it('takes the place of an unboxed one', async () => {
    const { id } = await add()
    const [unboxed, own] = [await unbox(), await make()]
    await wear(id, unboxed.id)
    await wear(id, own.id)
    expect(await coverOn(id)).toEqual({ id: own.id, design })
    expect(await collection()).toMatchObject([{ id: own.id, book: { id } }, { id: unboxed.id, book: null }])
  })

  it('can come with a new book, but not when it is the one of somebody else', async () => {
    const [own, theirs] = [await make(), await make(jonas)]
    expect((await add({ cover: own.id })).cover).toEqual({ id: own.id, design })
    const book = await add({ title: 'Krabat', cover: theirs.id })
    expect(book).not.toHaveProperty('cover')
    expect((await wear(book.id, theirs.id)).status).toBe(404)
    expect(await collection(jonas)).toMatchObject([{ id: theirs.id, book: null }])
  })

  it('can be seen by friends and the borrower, but does not go along to their copy', async () => {
    const { id } = await add()
    const own = await make()
    await wear(id, own.id)
    await befriend()
    expect(await coverOn(id, jonas, `shelves/${mira.id}`)).toEqual({ id: own.id, design })
    await lend(id)
    expect(await coverOn(id, jonas)).toEqual({ id: own.id, design })
    const { body: copy } = await send(jonas, 'POST', `borrowing/books/${id}/return`, { borrower: jonas.id })
    expect(copy).not.toHaveProperty('cover')
    expect(await coverOn(id)).toEqual({ id: own.id, design })
  })

  it('is deleted together with the account', async () => {
    await wear((await add()).id, (await make()).id)
    await deleteUser(db, mira.id)
    expect(await db.select().from(covers)).toEqual([])
  })
})

describe('buying a spin', () => {
  const zone = 'Europe/Berlin'
  const buy = (who = mira, fields: object = { zone }) => send(who, 'POST', 'wheel/spins', fields)

  it('takes 3,000 coins and adds a spin that is kept', async () => {
    await setCoins(mira, 6500)
    expect(await buy()).toEqual({ status: 200, body: { coins: 3500, wait: 0, respins: 1 } })
    expect((await buy()).body).toMatchObject({ coins: 500, respins: 2 })
    expect((await send(mira, 'GET', `wheel?zone=${zone}`)).body).toEqual({ wait: 0, respins: 2 })
  })

  it('needs enough coins and a time zone', async () => {
    await setCoins(mira, 2999)
    expect(await buy()).toEqual({ status: 409, body: { errors: { form: 'You don’t have enough coins.' } } })
    expect((await buy(jonas, {})).status).toBe(400)
    expect([await coinsOf(mira), await coinsOf(jonas)]).toEqual([2999, 100_000])
    expect((await send(mira, 'GET', `wheel?zone=${zone}`)).body.respins).toBe(0)
  })
})

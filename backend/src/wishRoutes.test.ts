import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { maxBooks } from '../../shared/books.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { maxWishes, type OwnWish } from '../../shared/wishes.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import { findCover } from './covers.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { removeFriend } from './friends.ts'
import { books, friendships, users, wishes } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
/** A friend of Mira. */
let jonas: typeof mira
/** Not a friend of Mira. */
let leni: typeof mira

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  leni = await createUser('Leni')
  await db.insert(friendships).values({ firstId: mira.id, secondId: jonas.id })
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
  vi.mocked(findCover).mockResolvedValue(undefined)
})
afterEach(() => {
  vi.clearAllMocks()
  server.closeAllConnections()
  server.close()
})

async function send(method: string, path: string, fields?: object, { cookie } = mira) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie },
    body: fields && JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}

const form = { title: 'Momo', author: 'Michael Ende', isbn: '978-3-522-20210-7', pages: '304', googleId: null }
const cover = {
  url: 'https://covers.openlibrary.org/b/id/1-L.jpg',
  googleId: 'XvApAQAAMAAJ',
  coverSize: { width: 330, height: 500 },
  spineColor: '#A31C0E',
  textColor: '#FFFFFF',
}
const automatic = {
  amazon: 'https://www.amazon.de/s?k=9783522202107',
  thalia: 'https://www.thalia.de/shop/home/suchartikel/EAN9783522202107',
}
const add = (fields: object = {}, who = mira) => send('POST', 'wishlist', { ...form, ...fields }, who)
const addId = async (fields?: object, who?: typeof mira): Promise<number> => (await add(fields, who)).body.id
const list = async (who = mira): Promise<OwnWish[]> => (await send('GET', 'wishlist', undefined, who)).body
const gone = { status: 404, body: { errors: { form: 'This book is no longer on your wishlist.' } } }

describe('adding a wish', () => {
  it('saves the book with its cover and both links, and leaves the shelf alone', async () => {
    vi.mocked(findCover).mockResolvedValue(cover)
    const { status, body } = await add()
    expect(status).toBe(201)
    expect(body).toEqual({
      id: expect.any(Number),
      title: 'Momo',
      author: 'Michael Ende',
      pages: 304,
      coverUrl: cover.url,
      googleId: cover.googleId,
      ...automatic,
    })
    expect(findCover).toHaveBeenCalledWith('9783522202107', null)
    expect(await list()).toEqual([{ ...body, isbn: '9783522202107' }])
    const [saved] = await db.select().from(wishes)
    expect(saved).toMatchObject({ ownerId: mira.id, isbn: '9783522202107', spineColor: '#A31C0E', amazonLink: null, thaliaLink: null })
    expect(await db.$count(books)).toBe(0)
  })

  it('checks the details like for the shelf', async () => {
    const { status, body } = await add({ title: ' ', author: '', isbn: 'x', pages: '0' })
    expect(status).toBe(400)
    expect(Object.keys(body.errors)).toEqual(['title', 'author', 'isbn', 'pages'])
    expect((await add({ googleId: '../../x?key=' })).status).toBe(400)
    expect(await list()).toEqual([])
  })

  it('takes no links, cover, color or owner from the browser', async () => {
    const { body } = await add({ amazon: 'javascript:x', amazonLink: 'http://x.example', coverUrl: 'x', spineColor: 'red', ownerId: leni.id })
    expect(body).toMatchObject({ ...automatic, coverUrl: null })
    expect((await db.select().from(wishes))[0]).toMatchObject({ ownerId: mira.id, amazonLink: null })
  })

  it('never adds the same book twice, also when it is sent again before the first one is saved', async () => {
    let finish = (_cover: undefined) => {}
    vi.mocked(findCover).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const both = [add(), add()]
    await vi.waitFor(() => expect(findCover).toHaveBeenCalledTimes(2))
    finish(undefined)
    const [one, two] = await Promise.all(both)
    expect([one!.status, two!.status]).toEqual([201, 201])
    expect(two!.body).toEqual(one!.body)
    const editions = [await addId({ isbn: '' }), await addId({ isbn: '' }), await addId({ isbn: '9783522202558' })]
    expect(editions[0]).toBe(editions[1])
    expect(await list()).toHaveLength(3)
    // Somebody else can have the same one.
    expect((await add({}, jonas)).body.id).not.toBe(one!.body.id)
  })

  it('puts the newest one at the top', async () => {
    for (const title of ['One', 'Two', 'Three']) await add({ title })
    expect((await list()).map(({ title }) => title)).toEqual(['Three', 'Two', 'One'])
  })

  it('works up to the limit, also with several at once, and with a full shelf', async () => {
    await fillShelf(maxBooks(plainShelf))
    await add()
    const { id: _id, ...wish } = (await db.select().from(wishes))[0]!
    await db.insert(wishes).values(Array.from({ length: maxWishes - 2 }, () => wish))
    const added = await Promise.all(['One', 'Two', 'Three'].map((title) => add({ title })))
    expect(added.map(({ status }) => status).sort()).toEqual([201, 409, 409])
    const form = 'Your wishlist is full. It holds up to 200 books.'
    expect(await add({ title: 'Four' })).toEqual({ status: 409, body: { errors: { form } } })
    expect(await list()).toHaveLength(maxWishes)
    expect((await add({}, jonas)).status).toBe(201)
  })
})

const fillShelf = (count: number) =>
  db.insert(books).values(
    Array.from({ length: count }, () => ({
      ownerId: mira.id, title: 'Emma', author: 'Jane Austen', spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140,
      owned: true, timesRead: 0, comment: '',
    })),
  )

describe('a wishlist', () => {
  const missing = { status: 404, body: { errors: { shelf: 'You can only visit the shelves of your friends.' } } }
  const visit = (id: unknown, who: typeof mira) => send('GET', `shelves/${id}/wishlist`, undefined, who)

  it('can be read by its owner and by friends, who see the same without the ISBN', async () => {
    await addId()
    const own = await list()
    const [{ isbn, ...wish }] = own as [OwnWish]
    expect(isbn).toBe('9783522202107')
    expect(await visit(mira.id, jonas)).toEqual({ status: 200, body: [wish] })
    expect(await visit(mira.id, mira)).toEqual({ status: 200, body: [wish] })
    expect(Object.keys(wish).sort()).toEqual(['amazon', 'author', 'coverUrl', 'googleId', 'id', 'pages', 'thalia', 'title'])
    expect(await list(jonas)).toEqual([])
  })

  it('looks to everybody else as if it did not exist, also right after a friendship has ended', async () => {
    await addId()
    for (const id of [mira.id, 2 ** 31 - 1, 2 ** 31, 0, 'x']) expect(await visit(id, leni)).toEqual(missing)
    await removeFriend(db, mira.id, jonas.id)
    expect(await visit(mira.id, jonas)).toEqual(missing)
  })

  it('needs a login', async () => {
    const nobody = { id: 0, cookie: '' }
    const id = await addId()
    for (const [method, path] of [
      ['GET', 'wishlist'],
      ['GET', `shelves/${mira.id}/wishlist`],
      ['POST', 'wishlist'],
      ['PUT', `wishlist/${id}/links`],
      ['POST', `wishlist/${id}/shelf`],
      ['DELETE', `wishlist/${id}`],
    ] as const) {
      expect((await send(method, path, method === 'GET' ? undefined : form, nobody)).status).toBe(401)
    }
  })

  it('can only be changed by its owner', async () => {
    const id = await addId()
    for (const who of [jonas, leni]) {
      expect(await send('PUT', `wishlist/${id}/links`, { amazon: 'https://evil.example/', thalia: '' }, who)).toEqual(gone)
      expect(await send('POST', `wishlist/${id}/shelf`, undefined, who)).toEqual(gone)
      expect(await send('DELETE', `wishlist/${id}`, undefined, who)).toEqual(gone)
    }
    expect(await list()).toMatchObject([{ id, ...automatic }])
    expect(await db.$count(books)).toBe(0)
  })

  it('is deleted together with the account', async () => {
    await addId()
    await addId({}, jonas)
    await deleteUser(db, mira.id)
    expect((await db.select().from(wishes)).map(({ ownerId }) => ownerId)).toEqual([jonas.id])
  })
})

describe('the links', () => {
  const save = (id: number, amazon: unknown, thalia: unknown = '') => send('PUT', `wishlist/${id}/links`, { amazon, thalia })

  it('can be replaced, and come back when the field is empty', async () => {
    const other = await addId({ title: 'Emma' })
    const id = await addId()
    const own = { amazon: 'https://shop.example/momo?a=1', thalia: 'https://other.example/' }
    expect((await save(id, own.amazon, own.thalia)).body).toMatchObject({ id, title: 'Momo', ...own })
    expect(await list()).toMatchObject([{ id, ...own }, { id: other, ...automatic }])
    expect((await save(id, own.amazon, ' ')).body).toMatchObject({ amazon: own.amazon, thalia: automatic.thalia })
    expect((await save(id, '')).body).toMatchObject(automatic)
  })

  it('are not saved as long as they are the automatic ones', async () => {
    const id = await addId({ isbn: '', title: 'Ä & B', author: 'x'.repeat(300) })
    const [wish] = await list()
    expect(wish!.amazon).toContain('?k=%C3%84+%26+B+xxx')
    expect((await save(id, wish!.amazon, wish!.thalia)).status).toBe(200)
    expect((await db.select().from(wishes))[0]).toMatchObject({ amazonLink: null, thaliaLink: null })
  })

  it('are refused with a text for each field, and nothing is saved', async () => {
    const id = await addId()
    const address = 'Enter a web address that starts with https://.'
    expect(await save(id, 'javascript:alert(1)', 'http://shop.example')).toEqual({
      status: 400,
      body: { errors: { amazon: address, thalia: address } },
    })
    expect((await save(id, 'https://shop.example/', 'https://a:b@shop.example')).body.errors).toEqual({
      thalia: 'Use an address without a username or a password.',
    })
    expect((await save(id, `https://shop.example/${'a'.repeat(2000)}`)).body.errors).toEqual({
      amazon: 'Use at most 2000 characters.',
    })
    expect(await list()).toMatchObject([automatic])
  })

  it('need a wish that is still there', async () => {
    expect(await save(2 ** 31 - 1, '')).toEqual(gone)
    expect(await save(0, '')).toEqual(gone)
  })
})

describe('putting a wish on the shelf', () => {
  const shelve = (id: number) => send('POST', `wishlist/${id}/shelf`)

  it('keeps the cover, the colors and the book at Google, and takes it off the wishlist', async () => {
    vi.mocked(findCover).mockResolvedValue(cover)
    const id = await addId()
    const other = await addId({ title: 'Emma' })
    vi.mocked(findCover).mockClear()
    const { status, body } = await shelve(id)
    expect(status).toBe(201)
    expect(body).toEqual({
      id: expect.any(Number),
      title: 'Momo',
      author: 'Michael Ende',
      isbn: '9783522202107',
      pages: 304,
      coverUrl: cover.url,
      coverSize: cover.coverSize,
      googleId: cover.googleId,
      spineColor: cover.spineColor,
      textColor: cover.textColor,
      height: 139,
      pose: null,
      owned: true,
      reading: null,
      timesRead: 0,
      rating: null,
      comment: '',
    })
    expect(findCover).not.toHaveBeenCalled()
    expect((await send('GET', 'books')).body.books).toEqual([body])
    expect((await list()).map(({ id }) => id)).toEqual([other])
  })

  it('keeps a cover of Hardcover, of which only the address and the size are saved', async () => {
    const url = 'https://assets.hardcover.app/edition/16193290/af6c35a5.jpg'
    const coverSize = { width: 306, height: 475 }
    vi.mocked(findCover).mockResolvedValue({ ...cover, url, coverSize, googleId: null })
    const id = await addId()
    expect((await list())[0]!.coverUrl).toBe(url)
    expect((await shelve(id)).body).toMatchObject({ coverUrl: url, coverSize, googleId: null })
  })

  it('works once, however often it is clicked', async () => {
    const id = await addId()
    const answers = await Promise.all([shelve(id), shelve(id), shelve(id)])
    expect(answers.map(({ status }) => status).sort()).toEqual([201, 404, 404])
    expect(await shelve(id)).toEqual(gone)
    expect(await db.$count(books)).toBe(1)
  })

  it('changes nothing with a full shelf', async () => {
    await fillShelf(maxBooks(plainShelf))
    const id = await addId()
    expect(await shelve(id)).toEqual({ status: 409, body: { errors: { form: 'Your shelf is full.' } } })
    expect(await db.$count(books)).toBe(maxBooks(plainShelf))
    expect(await list()).toMatchObject([{ id }])
  })

  it('takes only one of two wishes for the last place', async () => {
    await fillShelf(maxBooks(plainShelf) - 1)
    const ids = [await addId(), await addId({ title: 'Emma' })]
    const answers = await Promise.all(ids.map(shelve))
    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409])
    expect([await db.$count(books), await db.$count(wishes)]).toEqual([maxBooks(plainShelf), 1])
  })
})

describe('removing a wish', () => {
  it('only takes this one off the list', async () => {
    const id = await addId()
    const other = await addId({ title: 'Emma' })
    expect((await send('DELETE', `wishlist/${id}`)).status).toBe(204)
    expect(await send('DELETE', `wishlist/${id}`)).toEqual(gone)
    expect((await list()).map(({ id }) => id)).toEqual([other])
    expect(await db.$count(books)).toBe(0)
  })
})

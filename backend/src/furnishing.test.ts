import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { maxBooks } from '../../shared/books.ts'
import { inUse, plainShelf } from '../../shared/shelf.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { books, decorations, friendships, loans, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
let jonas: typeof mira

async function createUser(username: string, coins: number) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x', coins }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira', 10_000)
  jonas = await createUser('Jonas', 0)
  await db.insert(friendships).values({ firstId: mira.id, secondId: jonas.id })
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

async function send(who: typeof mira, method: string, path: string, fields?: unknown) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: fields === undefined ? undefined : JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}
const plain = { type: 'oak', color: '#4FA3FF', sections: 0, tops: [], decorations: [], dog: null, owned: [], sectionsAway: 0, topsAway: 0 }
const shelfOf = async (who: typeof mira) => (await send(who, 'GET', 'shelf')).body
const coinsOf = async (who: typeof mira) => (await db.select().from(users).where(eq(users.id, who.id)))[0]!.coins
const poor = { status: 409, body: { errors: { form: 'You don’t have enough coins.' } } }

const details = {
  title: 'Momo', author: 'Michael Ende', height: 140, owned: true, timesRead: 0, comment: '', spineColor: '#7A5BD0', textColor: '#FFFFFF',
}
const fill = (who: typeof mira, count: number) =>
  db.insert(books).values(Array.from({ length: count }, () => ({ ...details, ownerId: who.id }))).returning()

it('is an oak shelf without more sections at the start', async () => {
  expect(await shelfOf(mira)).toEqual(plain)
  expect((await send(mira, 'GET', 'books')).body).toEqual({ books: [], topBooks: [], shelf: plain })
})

describe('more shelf space', () => {
  it('can be bought again and again, as long as there are enough coins', async () => {
    for (const sections of [1, 2, 3, 4]) {
      const shelf = { ...plain, sections }
      expect(await send(mira, 'POST', 'shelf/sections')).toEqual({ status: 200, body: { coins: 10_000 - 2500 * sections, shelf } })
    }
    expect(await send(mira, 'POST', 'shelf/sections')).toEqual(poor)
    expect(await shelfOf(mira)).toMatchObject({ sections: 4 })
    expect(await shelfOf(jonas)).toEqual(plain)
  })

  it('has room for 25 more books each', async () => {
    const add = () => send(mira, 'POST', 'books', { title: 'Emma', author: 'Jane Austen', owned: true, timesRead: 0 })
    await fill(mira, maxBooks(plainShelf))
    expect((await add()).status).toBe(409)
    await send(mira, 'POST', 'shelf/sections')
    await fill(mira, 24)
    expect((await add()).status).toBe(201)
    expect((await add()).status).toBe(409)
    expect(await db.$count(books)).toBe(75)
  })

  it('counts for what its owner borrows, and not for who borrows from them', async () => {
    const [book] = await fill(mira, 1)
    await fill(jonas, maxBooks(plainShelf))
    await send(mira, 'POST', 'shelf/sections')
    expect((await send(jonas, 'GET', `shelves/${mira.id}`)).body.borrowing.isShelfFull).toBe(true)
    expect((await send(jonas, 'PUT', `borrowing/books/${book!.id}`)).status).toBe(409)
    await db.update(users).set({ sections: 1 }).where(eq(users.id, jonas.id))
    expect((await send(jonas, 'GET', `shelves/${mira.id}`)).body.borrowing.isShelfFull).toBe(false)
    expect((await send(jonas, 'PUT', `borrowing/books/${book!.id}`)).status).toBe(204)
  })

  it('takes books only in the compartments that are there', async () => {
    const [book] = await fill(mira, 1)
    const move = async (x: number, y = 121) => (await send(mira, 'PUT', 'books/poses', [{ id: book!.id, x, y, angle: 0 }])).status
    for (const x of [1200, 1080, 33, -500, 1e300]) expect(await move(x)).toBe(400)
    await send(mira, 'POST', 'shelf/sections')
    for (const x of [34, 1056, 1094, 1606]) expect(await move(x)).toBe(204)
    // In the post between the parts, behind the end, and in a board.
    for (const x of [1057, 1080, 1093, 1607, 1700]) expect(await move(x)).toBe(400)
    expect(await move(1200, 200)).toBe(400)
    expect((await send(mira, 'GET', 'books')).body.books[0].pose).toEqual({ x: 1606, y: 121, angle: 0 })
  })
})

describe('small shelves on top', () => {
  const buy = () => send(mira, 'POST', 'shelf/tops')
  const buySection = () => send(mira, 'POST', 'shelf/sections')

  it('stand next to each other until the row is full, and go to a lower row again when a section makes space', async () => {
    await db.update(users).set({ coins: 14_000 }).where(eq(users.id, mira.id))
    for (const [i, tops] of [[1], [2], [2, 1]].entries()) {
      expect(await buy()).toEqual({ status: 200, body: { coins: 12_500 - 1500 * i, shelf: { ...plain, tops } } })
    }
    await buySection()
    expect((await shelfOf(mira)).tops).toEqual([2, 1])
    for (const tops of [[3, 1], [3, 2], [3, 3], [3, 3, 1]]) expect((await buy()).body.shelf.tops).toEqual(tops)
    expect(await coinsOf(mira)).toBe(1000)
    expect(await shelfOf(jonas)).toEqual(plain)
    expect((await send(jonas, 'GET', `shelves/${mira.id}`)).body.shelf).toMatchObject({ sections: 1, tops: [3, 3, 1] })
  })

  it('need enough coins', async () => {
    await db.update(users).set({ coins: 1499 }).where(eq(users.id, mira.id))
    expect(await buy()).toEqual(poor)
    expect(await shelfOf(mira)).toEqual(plain)
  })

  it('have room for 10 more books each', async () => {
    const add = () => send(mira, 'POST', 'books', { title: 'Emma', author: 'Jane Austen', owned: true, timesRead: 0 })
    await fill(mira, 50)
    expect((await add()).status).toBe(409)
    await buy()
    await fill(mira, 9)
    expect((await add()).status).toBe(201)
    expect((await add()).status).toBe(409)
  })

  it('take books and decorations only where they are', async () => {
    const [book] = await fill(mira, 1)
    const moveBook = async (x: number, y: number) => (await send(mira, 'PUT', 'books/poses', [{ id: book!.id, x, y, angle: 0 }])).status
    const [plant] = (await send(mira, 'POST', 'shelf/decorations', { kind: 'plant' })).body.shelf.decorations
    const movePlant = async (bay: number, x: number) => (await send(mira, 'PUT', 'shelf/decorations', [{ id: plant.id, place: { bay, x } }])).status
    expect([await moveBook(300, -77), await movePlant(-1, 300)]).toEqual([400, 400])
    for (let i = 0; i < 3; i++) await buy()
    // The two next to each other, and the one above the first of them.
    for (const [x, y] of [[34, -77], [526, -77], [564, -77], [1056, -77], [300, -275]] as const) expect(await moveBook(x, y)).toBe(204)
    // In a post, behind the end, in the board between two rows, above the second one, and above everything.
    for (const [x, y] of [[550, -77], [1100, -77], [300, -190], [800, -275], [300, -473], [300, -1e300]] as const) expect(await moveBook(x, y)).toBe(400)
    for (const [bay, x] of [[-1, 34 + 57], [-1001, 1056 - 57], [-2, 526 - 57]] as const) expect(await movePlant(bay, x)).toBe(204)
    for (const [bay, x] of [[-1, 34 + 56], [-1001, 300], [-2001, 1300], [-1002, 800], [-3, 300], [-1e15, 300]] as const) expect(await movePlant(bay, x)).toBe(400)
  })
})

describe('putting extensions away', () => {
  const put = (kind: 'sections' | 'tops', away: unknown, who = mira) => send(who, 'PUT', `shelf/${kind}`, { away })
  const resize = (fields: Partial<typeof users.$inferInsert>) => db.update(users).set(fields).where(eq(users.id, mira.id))
  const refused = (form: string) => ({ status: 409, body: { errors: { form } } })
  const inSection = { x: 1300, y: 121, angle: 0 }
  const onTop = { x: 300, y: -77, angle: 0 }

  it('costs nothing, gives no coins back, and they can be placed again for free', async () => {
    await resize({ sections: 2, tops: [2], coins: 0 })
    expect(await put('sections', true)).toEqual({ status: 200, body: { ...plain, sections: 1, tops: [2], sectionsAway: 1 } })
    expect((await put('sections', true)).body).toMatchObject({ sections: 0, sectionsAway: 2 })
    expect((await put('tops', true)).body).toMatchObject({ tops: [1], topsAway: 1 })
    expect((await put('tops', true)).body).toMatchObject({ tops: [], topsAway: 2 })
    expect((await put('sections', false)).body).toMatchObject({ sections: 1, sectionsAway: 1, tops: [], topsAway: 2 })
    expect(await put('tops', false)).toEqual({ status: 200, body: { ...plain, sections: 1, sectionsAway: 1, tops: [1], topsAway: 1 } })
    expect(await coinsOf(mira)).toBe(0)
  })

  it('is not possible without any, and neither is placing one that is not put away', async () => {
    for (const kind of ['sections', 'tops'] as const) {
      expect(await put(kind, true)).toEqual(refused('There is no such extension on your shelf.'))
      expect(await put(kind, false)).toEqual(refused('You have no such extension that is put away.'))
      for (const away of [undefined, null, 1, 'true']) expect((await put(kind, away)).status).toBe(400)
    }
    expect(await shelfOf(mira)).toEqual(plain)
  })

  it('needs an empty one, whoever owns the book in it', async () => {
    await resize({ sections: 1, tops: [1] })
    const [own] = await fill(mira, 1)
    const [borrowed] = await fill(jonas, 1)
    const move = (id: number, pose: object) => send(mira, 'PUT', 'books/poses', [{ id, ...pose }])
    const expectUsed = async () => {
      expect(await put('sections', true)).toEqual(refused(inUse.section))
      expect(await put('tops', true)).toEqual(refused(inUse.top))
    }
    await db.insert(loans).values({ bookId: borrowed!.id, borrowerId: mira.id })
    await move(own!.id, inSection)
    await move(borrowed!.id, onTop)
    await expectUsed()
    await move(own!.id, onTop)
    await move(borrowed!.id, inSection)
    await expectUsed()
    // A lent book stays in its place.
    await db.insert(loans).values({ bookId: own!.id, borrowerId: jonas.id, pose: { x: 100, y: 121, angle: 0 } })
    expect((await put('tops', true)).status).toBe(409)
    for (const { id } of [own!, borrowed!]) await move(id, { x: 100, y: 121, angle: 0 })
    expect((await put('sections', true)).status).toBe(200)
    expect((await put('tops', true)).status).toBe(200)
  })

  it('doesn’t care about books without a place and those on other shelves', async () => {
    await resize({ sections: 1 })
    await fill(mira, 1)
    await db.update(users).set({ sections: 1 }).where(eq(users.id, jonas.id))
    const [other] = await fill(jonas, 1)
    await send(jonas, 'PUT', 'books/poses', [{ id: other!.id, ...inSection }])
    expect((await put('sections', true)).status).toBe(200)
  })

  it('needs one without decorations, but those that are put away are fine', async () => {
    await resize({ sections: 1, tops: [1] })
    const [{ id }] = (await send(mira, 'POST', 'shelf/decorations', { kind: 'plant' })).body.shelf.decorations
    const place = (place: object | null) => send(mira, 'PUT', 'shelf/decorations', [{ id, place }])
    await place({ bay: 5, x: 1300 })
    expect(await put('sections', true)).toEqual(refused(inUse.section))
    await place({ bay: -1, x: 300 })
    expect(await put('tops', true)).toEqual(refused(inUse.top))
    await place(null)
    expect((await put('tops', true)).status).toBe(200)
    expect((await put('sections', true)).status).toBe(200)
  })

  it('goes from the end, so that nothing else moves and no small shelf is left in the air', async () => {
    await resize({ sections: 1, tops: [3, 1] })
    expect(await put('sections', true)).toEqual(refused(inUse.sectionBelowTop))
    const [book] = await fill(mira, 1)
    await send(mira, 'PUT', 'books/poses', [{ id: book!.id, x: 300, y: -275, angle: 0 }])
    expect((await put('tops', true)).body.tops).toEqual([2, 1])
    expect(await put('tops', true)).toEqual({ status: 200, body: expect.objectContaining({ tops: [1, 1] }) })
    expect(await put('tops', true)).toEqual(refused(inUse.top))
    expect((await put('sections', true)).body).toMatchObject({ sections: 0, tops: [1, 1] })
  })

  it('keeps the dog bed in front of the shelf, also if it is put away', async () => {
    for (const away of [false, true]) {
      await resize({ sections: 1, dog: { x: 1440, away, name: 'Waldi' } })
      expect((await put('sections', true)).body.dog).toEqual({ x: 890, away, name: 'Waldi' })
    }
    await resize({ sections: 1, dog: { x: 300, away: false } })
    expect((await put('sections', true)).body.dog).toEqual({ x: 300, away: false })
  })

  it('leaves no room there, and refuses all books that come later', async () => {
    await resize({ sections: 1 })
    await fill(mira, 50)
    const [book] = await db.select().from(books)
    const add = () => send(mira, 'POST', 'books', { title: 'Emma', author: 'Jane Austen', owned: true, timesRead: 0 })
    await put('sections', true)
    expect((await add()).status).toBe(409)
    const moved = [{ id: book!.id, x: 100, y: 121, angle: 0 }, { id: book!.id + 1, ...inSection }]
    expect((await send(mira, 'PUT', 'books/poses', moved)).status).toBe(400)
    expect((await db.select().from(books)).every(({ pose }) => pose === null)).toBe(true)
  })

  it('is only known to the owner', async () => {
    await resize({ sections: 1, tops: [1] })
    for (const kind of ['sections', 'tops'] as const) await put(kind, true)
    expect((await send(mira, 'GET', 'books')).body.shelf).toMatchObject({ sectionsAway: 1, topsAway: 1 })
    const { shelf } = (await send(jonas, 'GET', `shelves/${mira.id}`)).body
    expect(shelf).toEqual({ type: 'oak', color: '#4FA3FF', sections: 0, tops: [], decorations: [], dog: null })
  })
})

describe('the types', () => {
  it('are in use as soon as they are bought, and cost nothing the second time', async () => {
    const dark = { ...plain, type: 'dark', owned: ['dark'] }
    expect(await send(mira, 'POST', 'shelf/types', { type: 'dark' })).toEqual({ status: 200, body: { coins: 8000, shelf: dark } })
    await send(mira, 'PUT', 'shelf/type', { type: 'oak' })
    expect(await send(mira, 'POST', 'shelf/types', { type: 'dark' })).toEqual({ status: 200, body: { coins: 8000, shelf: dark } })
    const both = { ...plain, type: 'plastic', owned: ['dark', 'plastic'] }
    expect(await send(mira, 'POST', 'shelf/types', { type: 'plastic' })).toEqual({ status: 200, body: { coins: 5000, shelf: both } })
  })

  it('can be changed for free, but only to one that the user has', async () => {
    expect((await send(mira, 'PUT', 'shelf/type', { type: 'dark' })).status).toBe(409)
    await send(mira, 'POST', 'shelf/types', { type: 'dark' })
    for (const type of ['oak', 'dark', 'oak']) {
      expect(await send(mira, 'PUT', 'shelf/type', { type })).toEqual({ status: 200, body: { ...plain, type, owned: ['dark'] } })
    }
    expect((await send(mira, 'PUT', 'shelf/type', { type: 'plastic' })).status).toBe(409)
    expect(await coinsOf(mira)).toBe(8000)
  })

  it('need enough coins', async () => {
    for (const type of ['dark', 'plastic']) expect(await send(jonas, 'POST', 'shelf/types', { type })).toEqual(poor)
    expect(await shelfOf(jonas)).toEqual(plain)
  })

  it.each([undefined, {}, { type: 'oak' }, { type: 'gold' }, { type: ['dark'] }, { type: null }])('can’t be bought with %o', async (fields) => {
    expect((await send(mira, 'POST', 'shelf/types', fields)).status).toBe(400)
    expect(await coinsOf(mira)).toBe(10_000)
  })
})

describe('the color', () => {
  it('belongs to the plastic shelf and stays while another one is in use', async () => {
    expect((await send(mira, 'PUT', 'shelf/color', { color: '#112233' })).status).toBe(409)
    await send(mira, 'POST', 'shelf/types', { type: 'plastic' })
    expect((await send(mira, 'PUT', 'shelf/color', { color: '#aabbcc' })).body).toMatchObject({ type: 'plastic', color: '#AABBCC' })
    await send(mira, 'PUT', 'shelf/type', { type: 'oak' })
    expect(await shelfOf(mira)).toMatchObject({ type: 'oak', color: '#AABBCC' })
  })

  it.each([undefined, 'red', '#fff', '#1234567', '#12345G', 'url(x)', '#112233;', 112233, ['#112233']])('is refused as %o', async (color) => {
    await send(mira, 'POST', 'shelf/types', { type: 'plastic' })
    expect((await send(mira, 'PUT', 'shelf/color', { color })).status).toBe(400)
    expect(await shelfOf(mira)).toMatchObject({ color: '#4FA3FF' })
  })
})

it('shows a visitor how the shelf looks, but not what else its owner has', async () => {
  await send(mira, 'POST', 'shelf/types', { type: 'dark' })
  await send(mira, 'POST', 'shelf/types', { type: 'plastic' })
  await send(mira, 'POST', 'shelf/sections')
  const { body } = await send(jonas, 'GET', `shelves/${mira.id}`)
  expect(body.shelf).toEqual({ type: 'plastic', color: '#4FA3FF', sections: 1, tops: [], decorations: [], dog: null })
  expect(body.owner).toEqual({ id: mira.id, username: 'Mira', picture: null })
})

describe('decorations', () => {
  const buy = async (kind: string, who = mira) => (await send(who, 'POST', 'shelf/decorations', { kind })).body.shelf.decorations.at(-1).id as number
  const move = async (moved: unknown, who = mira) => (await send(who, 'PUT', 'shelf/decorations', moved)).status
  const placesOf = async (who: typeof mira) => (await shelfOf(who)).decorations.map(({ place }: any) => place)

  it('can be bought again and again, as long as there are enough coins', async () => {
    const list: unknown[] = []
    for (const kind of ['plant', 'cactus', 'plant', 'plant', 'cactus']) {
      const { status, body } = await send(mira, 'POST', 'shelf/decorations', { kind })
      list.push({ id: expect.any(Number), kind, place: null })
      expect([status, body]).toEqual([200, { coins: 10_000 - 2000 * list.length, shelf: { ...plain, decorations: list } }])
    }
    expect(await send(mira, 'POST', 'shelf/decorations', { kind: 'cactus' })).toEqual(poor)
    expect(await db.$count(decorations)).toBe(5)
    expect((await send(mira, 'GET', 'books')).body).toEqual({ books: [], topBooks: [], shelf: { ...plain, decorations: list } })
  })

  it('are paid in full and put away, whatever else is sent', async () => {
    const extra = { price: 0, coins: 999_999, id: 7777, ownerId: 1, place: { bay: 0, x: 500 } }
    const { status, body } = await send(mira, 'POST', 'shelf/decorations', { kind: 'plant', ...extra })
    expect([status, body.coins]).toEqual([200, 8000])
    expect(body.shelf.decorations).toEqual([{ id: expect.any(Number), kind: 'plant', place: null }])
    expect(body.shelf.decorations[0].id).not.toBe(7777)
    expect(await db.$count(decorations)).toBe(1)
  })

  it('have their own prices and widths', async () => {
    const { status, body } = await send(mira, 'POST', 'shelf/decorations', { kind: 'gramophone' })
    expect([status, body.coins]).toEqual([200, 5000])
    const [{ id }] = body.shelf.decorations
    expect(await move([{ id, place: { bay: 0, x: 34 + 55 } }])).toBe(204)
    expect(await move([{ id, place: { bay: 0, x: 34 + 54 } }])).toBe(400)
  })

  it('include the terrarium, which costs the most', async () => {
    const { status, body } = await send(mira, 'POST', 'shelf/decorations', { kind: 'terrarium' })
    expect([status, body.coins]).toEqual([200, 2000])
    const [{ id }] = body.shelf.decorations
    expect(await move([{ id, place: { bay: 0, x: 34 + 110.5 } }])).toBe(204)
    expect(await move([{ id, place: { bay: 0, x: 34 + 110 } }])).toBe(400)
  })

  it.each([undefined, {}, { kind: 'dog' }, { kind: ['plant'] }, { kind: null }, { kind: 'toString' }])('can’t be bought with %o', async (fields) => {
    expect((await send(mira, 'POST', 'shelf/decorations', fields)).status).toBe(400)
    expect(await coinsOf(mira)).toBe(10_000)
  })

  it('can be placed, moved and put away', async () => {
    const [plant, cactus] = [await buy('plant'), await buy('cactus')]
    expect(await move([{ id: plant, place: { bay: 0, x: 500.25 } }, { id: cactus, place: { bay: 2, x: 100 } }])).toBe(204)
    expect(await placesOf(mira)).toEqual([{ bay: 0, x: 500.25 }, { bay: 2, x: 100 }])
    expect(await move([{ id: plant, place: null }])).toBe(204)
    expect(await placesOf(mira)).toEqual([null, { bay: 2, x: 100 }])
    expect(await move([])).toBe(204)
    expect(await coinsOf(mira)).toBe(6000)
  })

  it('only stand where all of them is inside a compartment that is there', async () => {
    const [plant, cactus] = [await buy('plant'), await buy('cactus')]
    const at = (id: number, bay: number, x: number) => move([{ id, place: { bay, x } }])
    for (const x of [34 + 57, 1056 - 57]) expect(await at(plant, 0, x)).toBe(204)
    for (const x of [34 + 56, 1056 - 56, -500, 1e300]) expect(await at(plant, 0, x)).toBe(400)
    expect(await at(cactus, 1, 34 + 39)).toBe(204)
    expect(await at(cactus, 1, 34 + 38)).toBe(400)
    expect(await at(plant, 3, 1300)).toBe(400)
    await send(mira, 'POST', 'shelf/sections')
    for (const x of [1094 + 57, 1606 - 57]) expect(await at(plant, 3, x)).toBe(204)
    for (const x of [1094 + 56, 1606 - 56, 500]) expect(await at(plant, 3, x)).toBe(400)
    expect(await at(plant, 6, 1800)).toBe(400)
    expect(await placesOf(mira)).toEqual([{ bay: 3, x: 1606 - 57 }, { bay: 1, x: 73 }])
  })

  it.each<[string, (id: number) => unknown]>([
    ['nothing', () => undefined],
    ['no list', () => ({})],
    ['no id', () => [{ place: null }]],
    ['no place', (id) => [{ id }]],
    ['a text as place', (id) => [{ id, place: 'top' }]],
    ['a wrong compartment', (id) => [{ id, place: { bay: 0.5, x: 500 } }]],
    ['a compartment above the shelf', (id) => [{ id, place: { bay: -1, x: 500 } }]],
    ['a text as x', (id) => [{ id, place: { bay: 0, x: '500' } }]],
    ['a good and a bad one', (id) => [{ id, place: { bay: 0, x: 500 } }, { id, place: { bay: 0, x: 5 } }]],
  ])('refuses %s', async (_name, moved) => {
    expect(await move(moved(await buy('plant')))).toBe(400)
    expect(await placesOf(mira)).toEqual([null])
  })

  it('stay where they are when somebody else wants to move them, and keep nothing else that is sent', async () => {
    const plant = await buy('plant')
    await move([{ id: plant, place: { bay: 0, x: 500, y: 3 }, kind: 'cactus' }])
    expect(await move([{ id: plant, place: null }], jonas)).toBe(204)
    expect((await shelfOf(mira)).decorations).toEqual([{ id: plant, kind: 'plant', place: { bay: 0, x: 500 } }])
  })

  it('are shown to visitors, but not those that are put away', async () => {
    await buy('plant')
    const cactus = await buy('cactus')
    await move([{ id: cactus, place: { bay: 1, x: 500 } }])
    const { body } = await send(jonas, 'GET', `shelves/${mira.id}`)
    expect(body.shelf.decorations).toEqual([{ id: cactus, kind: 'cactus', place: { bay: 1, x: 500 } }])
  })

  it('are deleted together with the account', async () => {
    await buy('plant')
    await db.delete(users).where(eq(users.id, mira.id))
    expect(await db.$count(decorations)).toBe(0)
  })
})

describe('the dog', () => {
  const buy = (who = mira) => send(who, 'POST', 'shelf/dog')
  const move = async (dog: unknown, who = mira) => (await send(who, 'PUT', 'shelf/dog', dog)).status
  const dogOf = async (who: typeof mira) => (await shelfOf(who)).dog
  const seenBy = async (who: typeof mira) => (await send(who, 'GET', `shelves/${mira.id}`)).body.shelf.dog

  it('is bought once, and comes with its bed in front of the shelf', async () => {
    const shelf = { ...plain, dog: { x: 850, away: false } }
    expect(await buy()).toEqual({ status: 200, body: { coins: 0, shelf } })
    expect((await send(mira, 'GET', 'books')).body).toEqual({ books: [], topBooks: [], shelf })
  })

  it('costs and changes nothing the second time', async () => {
    await db.update(users).set({ coins: 25_000 }).where(eq(users.id, mira.id))
    await buy()
    await move({ x: 300, away: true })
    const { status, body } = await buy()
    expect([status, body.coins, body.shelf.dog]).toEqual([200, 15_000, { x: 300, away: true }])
  })

  it('needs enough coins', async () => {
    await db.update(users).set({ coins: 9999 }).where(eq(users.id, mira.id))
    expect(await buy()).toEqual(poor)
    expect([await dogOf(mira), await coinsOf(mira)]).toEqual([null, 9999])
  })

  it('only gets a place where all of its bed is in front of the shelf', async () => {
    await buy()
    for (const x of [210, 890, 500.25]) expect(await move({ x, away: false })).toBe(204)
    for (const x of [209, 891, 1440, -500, 1e300]) expect(await move({ x, away: false })).toBe(400)
    expect(await dogOf(mira)).toEqual({ x: 500.25, away: false })
    await db.update(users).set({ sections: 1 }).where(eq(users.id, mira.id))
    expect(await move({ x: 1440, away: false })).toBe(204)
    expect(await move({ x: 1441, away: false })).toBe(400)
  })

  it.each([undefined, null, [], {}, { x: 300 }, { away: false }, { x: '300', away: false }, { x: null, away: true }, { x: 300, away: 0 }])(
    'refuses %o', async (dog) => {
      await buy()
      expect(await move(dog)).toBe(400)
      expect(await dogOf(mira)).toEqual({ x: 850, away: false })
    },
  )

  it('can’t be placed by somebody who has none, and keeps nothing else that is sent', async () => {
    expect(await move({ x: 300, away: false }, jonas)).toBe(400)
    expect(await dogOf(jonas)).toBeNull()
    await buy()
    await move({ x: 300, away: false, name: 'Rex' })
    expect(await dogOf(mira)).toEqual({ x: 300, away: false })
  })

  describe('its name', () => {
    const name = (name: unknown, who = mira) => send(who, 'PUT', 'shelf/dog/name', { name })
    const nameOf = async () => (await dogOf(mira)).name

    it('is given, changed and taken away, and visitors see it', async () => {
      await buy()
      expect(await seenBy(jonas)).not.toHaveProperty('name')
      const { status, body } = await name('Waldi')
      expect([status, body]).toEqual([200, { ...plain, dog: { x: 850, away: false, name: 'Waldi' } }])
      expect(await seenBy(jonas)).toEqual({ x: 850, away: false, name: 'Waldi' })
      await name('Rex')
      expect(await nameOf()).toBe('Rex')
      await name(' ')
      expect(await dogOf(mira)).toEqual({ x: 850, away: false })
    })

    it('stays when the bed is moved, put away and placed again, also by a page that doesn’t know it', async () => {
      await buy()
      await name('Waldi')
      await move({ x: 300, away: true })
      expect(await seenBy(jonas)).toBeNull()
      await move({ x: 400, away: false, name: 'Rex' })
      await move({ x: 500, away: false, name: '' })
      expect(await dogOf(mira)).toEqual({ x: 500, away: false, name: 'Waldi' })
      await buy()
      expect(await nameOf()).toBe('Waldi')
    })

    it('has nothing invisible in it, and at most 30 characters', async () => {
      await buy()
      await name('  Wal\u200bdi\n\u202e ')
      expect(await nameOf()).toBe('Waldi')
      expect((await name('🐶'.repeat(30))).status).toBe(200)
      expect(await name('a'.repeat(31))).toEqual({ status: 400, body: { errors: { form: 'Use at most 30 characters.' } } })
      expect(await nameOf()).toBe('🐶'.repeat(30))
    })

    it.each([undefined, null, 7, ['Rex'], { a: 1 }])('can’t be %o', async (value) => {
      await buy()
      expect((await name(value)).status).toBe(400)
      expect(await dogOf(mira)).toEqual({ x: 850, away: false })
    })

    it('needs a dog', async () => {
      expect(await name('Rex', jonas)).toEqual({ status: 409, body: { errors: { form: 'You don’t have a dog yet.' } } })
      expect(await dogOf(jonas)).toBeNull()
    })
  })

  it('is shown to visitors, unless it is put away', async () => {
    expect(await seenBy(jonas)).toBeNull()
    await buy()
    expect(await seenBy(jonas)).toEqual({ x: 850, away: false })
    await move({ x: 850, away: true })
    expect(await seenBy(jonas)).toBeNull()
  })
})

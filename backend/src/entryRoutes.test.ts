import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { maxEntries } from '../../shared/entries.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { books, notes, quotes, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
let jonas: typeof mira
/** Belongs to Mira. */
let book: number

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

async function createBook(ownerId: number) {
  const look = { spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140 }
  const details = { title: 'Momo', author: 'Michael Ende', owned: true, timesRead: 0, comment: '' }
  return (await db.insert(books).values({ ownerId, ...details, ...look }).returning())[0]!.id
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  book = await createBook(mira.id)
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/books`
})
afterEach(() => {
  server.closeAllConnections()
  server.close()
})

async function send(method: string, path: string, fields?: object, cookie = mira.cookie) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie },
    body: fields && JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}
const list = async () => (await send('GET', `${book}/entries`)).body
const add = async (kind: string, page: number, text: string) =>
  (await send('POST', `${book}/${kind}s`, { page: `${page}`, text })).body

describe('quotes and notes', () => {
  it('are saved and come back by their page number, then in the order they were added', async () => {
    const quote = await send('POST', `${book}/quotes`, { page: ' 48 ', text: ' One\r\ntwo\u0000 ', writer: 'x', id: 1 })
    const writer = { id: mira.id, username: 'Mira', picture: null }
    expect(quote).toEqual({ status: 201, body: { id: expect.any(Number), page: 48, text: 'One\ntwo', writer, likes: [] } })
    const others = [await add('quote', 100, 'Late'), await add('quote', 9, 'Early'), await add('quote', 48, 'Same page')]
    const note = await add('note', 3, 'Mine')
    expect(note).toEqual({ id: expect.any(Number), page: 3, text: 'Mine' })
    expect(await list()).toEqual({ quotes: [others[1], quote.body, others[2], others[0]], notes: [note] })
  })

  it.each(['quote', 'note'])('can be changed and deleted: %s', async (kind) => {
    const entry = await add(kind, 1, 'Old')
    const other = await add(kind, 2, 'Other')
    const changed = await send('PUT', `${book}/${kind}s/${entry.id}`, { page: '5', text: 'New' })
    expect(changed).toEqual({ status: 200, body: { ...entry, page: 5, text: 'New' } })
    expect((await list())[`${kind}s`]).toEqual([other, changed.body])
    expect((await send('DELETE', `${book}/${kind}s/${entry.id}`)).status).toBe(204)
    expect((await list())[`${kind}s`]).toEqual([other])
    const gone = { status: 404, body: { errors: { form: `This ${kind} is no longer in the book.` } } }
    expect(await send('DELETE', `${book}/${kind}s/${entry.id}`)).toEqual(gone)
    expect(await send('PUT', `${book}/${kind}s/${entry.id}`, { page: '5', text: 'New' })).toEqual(gone)
  })

  it('need a text and a page number', async () => {
    const noText = { text: 'Write the quote first.' }
    const noPage = { page: 'Enter the page number, for example 42.' }
    const badPage = { page: 'Use a number from 1 to 9999.' }
    const { id } = await add('quote', 1, 'x')
    for (const [fields, errors] of [
      [{}, { ...noText, ...noPage }],
      [{ text: ' \u200b\n', page: '1' }, noText],
      [{ text: ['x'], page: 1 }, { ...noText, ...noPage }],
      [{ text: 'x'.repeat(501), page: '1' }, { text: 'Use at most 500 characters.' }],
      [{ text: 'x', page: '1.5' }, noPage],
      [{ text: 'x', page: '-1' }, noPage],
      [{ text: 'x', page: '0' }, badPage],
      [{ text: 'x', page: '10000' }, badPage],
    ] as const) {
      expect(await send('POST', `${book}/quotes`, fields)).toEqual({ status: 400, body: { errors } })
      expect(await send('PUT', `${book}/quotes/${id}`, fields)).toEqual({ status: 400, body: { errors } })
    }
    expect((await send('POST', `${book}/notes`, {})).body.errors.text).toBe('Write the note first.')
    expect((await send('POST', `${book}/notes`, { text: 'x'.repeat(500), page: '9999' })).status).toBe(201)
  })

  it('have a limit for each book', async () => {
    const many = Array.from({ length: maxEntries }, (_, i) => ({ bookId: book, writerId: mira.id, page: i + 1, text: 'x' }))
    await db.insert(quotes).values(many)
    await db.insert(notes).values(many.slice(1))
    // The notes of others don't count.
    await db.insert(notes).values({ bookId: book, writerId: jonas.id, page: 1, text: 'x' })
    const form = 'This book already has 200 quotes, which is the most it can hold.'
    expect(await send('POST', `${book}/quotes`, { text: 'x', page: '1' })).toEqual({ status: 409, body: { errors: { form } } })
    expect((await send('POST', `${book}/notes`, { text: 'x', page: '1' })).status).toBe(201)
    expect((await send('POST', `${book}/notes`, { text: 'x', page: '1' })).status).toBe(409)
  })

  it('are deleted together with the book', async () => {
    await add('quote', 1, 'x')
    await add('note', 1, 'x')
    await send('DELETE', `${book}`)
    expect(await db.$count(quotes)).toBe(0)
    expect(await db.$count(notes)).toBe(0)
  })
})

describe('what belongs to somebody else', () => {
  it('is not there on another shelf', async () => {
    const quote = await add('quote', 1, 'x')
    const note = await add('note', 1, 'x')
    const fields = { text: 'Hello', page: '1' }
    for (const [method, path] of [
      ['GET', 'entries'],
      ['POST', 'quotes'],
      ['POST', 'notes'],
      ['PUT', `quotes/${quote.id}`],
      ['PUT', `notes/${note.id}`],
      ['DELETE', `quotes/${quote.id}`],
      ['DELETE', `notes/${note.id}`],
    ] as const) {
      const body = method === 'GET' ? undefined : fields
      expect((await send(method, `${book}/${path}`, body, jonas.cookie)).status).toBe(404)
      expect((await send(method, `${book}/${path}`, body, '')).status).toBe(401)
    }
    expect(await list()).toEqual({ quotes: [quote], notes: [note] })
  })

  it('cannot be reached through an own book either', async () => {
    const own = await createBook(jonas.id)
    const quote = await add('quote', 1, 'x')
    const note = await add('note', 1, 'x')
    for (const path of [`quotes/${quote.id}`, `notes/${note.id}`]) {
      expect((await send('PUT', `${own}/${path}`, { text: 'Hello', page: '1' }, jonas.cookie)).status).toBe(404)
      expect((await send('DELETE', `${own}/${path}`, undefined, jonas.cookie)).status).toBe(404)
    }
    expect(await list()).toEqual({ quotes: [quote], notes: [note] })
  })

  it('is a quote the owner of the book can delete but not change, and a note nobody else learns about', async () => {
    // Jonas had borrowed the book.
    const written = { bookId: book, writerId: jonas.id, page: 1, text: 'By Jonas' }
    const [quote] = await db.insert(quotes).values(written).returning()
    const [note] = await db.insert(notes).values(written).returning()
    const writer = { id: jonas.id, username: 'Jonas', picture: null }
    expect(await list()).toEqual({ quotes: [{ id: quote!.id, page: 1, text: 'By Jonas', writer, likes: [] }], notes: [] })
    const fields = { text: 'By Mira', page: '1' }
    expect((await send('PUT', `${book}/quotes/${quote!.id}`, fields)).status).toBe(404)
    expect((await send('PUT', `${book}/notes/${note!.id}`, fields)).status).toBe(404)
    expect((await send('DELETE', `${book}/notes/${note!.id}`)).status).toBe(404)
    expect((await db.select().from(notes))[0]!.text).toBe('By Jonas')
    expect((await send('DELETE', `${book}/quotes/${quote!.id}`)).status).toBe(204)
  })

  it('stays as a quote without a name when the account is deleted, while notes disappear', async () => {
    const written = { bookId: book, writerId: jonas.id, page: 1, text: 'By Jonas' }
    await db.insert(quotes).values(written)
    await db.insert(notes).values(written)
    await deleteUser(db, jonas.id)
    expect((await list()).quotes).toEqual([{ id: expect.any(Number), page: 1, text: 'By Jonas', writer: null, likes: [] }])
    expect(await db.$count(notes, eq(notes.bookId, book))).toBe(0)
  })
})

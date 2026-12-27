import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { measureCovers } from './coverSizes.ts'
import { loadCover } from './covers.ts'
import type { Database } from './database.ts'
import { books, loans, users, wishes } from './schema.ts'
import { createTestDatabase } from './testDatabase.ts'

vi.mock('./covers.ts')

let db: Database
let mira: number
let jonas: number

beforeAll(async () => {
  db = await createTestDatabase()
}, 30_000)
beforeEach(async () => {
  await db.delete(users)
  const added = await db
    .insert(users)
    .values([{ username: 'Mira', passwordHash: 'x' }, { username: 'Jonas', passwordHash: 'x' }])
    .returning()
  ;[mira, jonas] = added.map(({ id }) => id) as [number, number]
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.mocked(loadCover).mockReset()
  vi.restoreAllMocks()
})

const small = 'https://covers.example/small.jpg'
const large = 'https://covers.example/large.jpg'
const coverSize = { width: 575, height: 863 }
const colors = { spineColor: '#000000', textColor: '#FFFFFF' }
const details = { title: 'Momo', author: 'Michael Ende', spineColor: '#A31C0E', textColor: '#FFFFFF' }
const add = async (more: Partial<typeof books.$inferInsert>) =>
  (await db
    .insert(books)
    .values({ ownerId: mira, ...details, coverUrl: small, height: 120, owned: true, timesRead: 0, comment: '', ...more })
    .returning())[0]!.id
const all = () => db.select().from(books).orderBy(books.id)

it('gives old books the size of their cover, and lets them stand where they stood', async () => {
  vi.mocked(loadCover).mockResolvedValue({ url: large, coverSize, ...colors })
  const lent = await add({ pose: { x: 100, y: 131, angle: 0 } })
  await add({ pose: { x: 300, y: 170, angle: 90 } })
  await add({ pose: null })
  await db.insert(loans).values({ bookId: lent, borrowerId: jonas, pose: { x: 500, y: 325, angle: 0 } })
  await db.insert(wishes).values({ ownerId: mira, ...details, coverUrl: small })
  await measureCovers(db)

  expect(loadCover).toHaveBeenCalledTimes(1)
  const list = await all()
  // Their color stays, and so does the lower end of those that stand.
  for (const book of list) expect(book).toMatchObject({ coverUrl: large, coverSize, height: 138, spineColor: '#A31C0E' })
  expect(list.map(({ pose }) => pose)).toEqual([{ x: 100, y: 122, angle: 0 }, { x: 300, y: 170, angle: 90 }, null])
  expect((await db.select().from(loans))[0]!.pose).toEqual({ x: 500, y: 316, angle: 0 })
  expect((await db.select().from(wishes))[0]).toMatchObject({ coverUrl: large, coverSize })

  // Nothing is left for the next start.
  await measureCovers(db)
  expect(loadCover).toHaveBeenCalledTimes(1)
})

it('leaves out books without a cover, and those whose cover can’t be reached', async () => {
  await add({ coverUrl: null })
  await add({ coverUrl: 'https://covers.example/gone.jpg' })
  await add({ coverUrl: 'https://covers.example/zz.jpg' })
  const before = await all()
  vi.mocked(loadCover).mockImplementation(async (url) => {
    if (url.includes('gone')) throw new Error('covers.example answered with 503')
    return { url, coverSize, ...colors }
  })
  await measureCovers(db)
  const [plain, gone, measured] = await all()
  expect([plain, gone]).toEqual(before.slice(0, 2))
  expect(measured).toMatchObject({ coverSize, height: 138 })
})

import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { secondsPerQuote } from '../../shared/quoteOffs.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { removeFriend } from './friends.ts'
import { mergeShelves, pickQuotes, settleRounds } from './quoteOffs.ts'
import { books, friendships, loans, quoteOffs, quotes, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

let db: Database
let server: Server
let url: string
/** Jonas and Leni are friends of Mira, but not of each other. */
let mira: { id: number; name: string; cookie: string }
let jonas: typeof mira
let leni: typeof mira

async function createUser(name: string) {
  const [user] = await db.insert(users).values({ username: name, passwordHash: 'x' }).returning()
  // Longer than any test goes on, whatever time it is there.
  return { id: user!.id, name, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}
const befriend = (a: typeof mira, b: typeof mira) =>
  db.insert(friendships).values({ firstId: Math.min(a.id, b.id), secondId: Math.max(a.id, b.id) })
const look = { spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140, owned: true, timesRead: 0, comment: '' }
async function createBook(owner: typeof mira, title: string, texts: string[], writer: typeof mira | null = owner) {
  const [book] = await db.insert(books).values({ ownerId: owner.id, title, author: `Author of ${title}`, ...look }).returning()
  for (const text of texts) await db.insert(quotes).values({ bookId: book!.id, writerId: writer?.id ?? null, page: 7, text })
  return book!.id
}
const setTime = (time: string) => vi.setSystemTime(new Date(time))
const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000)
const days = (count: number) => count * 24 * 60 * 60

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(quoteOffs)
  await db.delete(users)
  vi.useFakeTimers({ toFake: ['Date'] })
  setTime('2026-12-24T12:00:00Z')
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  leni = await createUser('Leni')
  await befriend(mira, jonas)
  await befriend(mira, leni)
  await createBook(mira, 'Momo', ['mira one', 'mira two'])
  // Nobody knows any more who wrote it, which doesn't matter.
  await createBook(mira, 'Emma', ['mira three'], null)
  await createBook(jonas, 'Dune', ['jonas one'])
  await createBook(jonas, 'Ulysses', ['jonas two'])
  await createBook(jonas, 'Tschick', ['jonas three'])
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
const start = (who: typeof mira, friend: typeof mira) => send(who, 'POST', 'quote-offs', { friend: friend.id, zone: 'Europe/Berlin' })
const next = (who: typeof mira, id: number) => send(who, 'POST', `quote-offs/${id}/next`)
const reply = (who: typeof mira, id: number, quote: number, book: number | null) =>
  send(who, 'POST', `quote-offs/${id}/answer`, { quote, book })
const view = (who: typeof mira, id: number) => send(who, 'GET', `quote-offs/${id}`)
const see = (who: typeof mira, id: number) => send(who, 'POST', `quote-offs/${id}/seen`)
const accept = (who: typeof mira, id: number) => send(who, 'POST', `quote-offs/${id}/accept`)
const decline = (who: typeof mira, id: number) => send(who, 'DELETE', `quote-offs/${id}/invitation`)
const rivals = async (who: typeof mira) => (await send(who, 'GET', 'quote-offs?zone=Europe/Berlin')).body
const rivalOf = async (who: typeof mira, friend: typeof mira) => (await rivals(who)).find(({ person }: any) => person.id === friend.id)
const leaders = async (who: typeof mira) => (await send(who, 'GET', 'quote-offs/leaderboard')).body
const newsOf = async (who: typeof mira): Promise<any[]> => (await send(who, 'GET', 'notifications')).body
const kindsOf = async (who: typeof mira) => (await newsOf(who)).map(({ kind }) => kind)
const coinsOf = async (who: typeof mira) => (await db.select().from(users).where(eq(users.id, who.id)))[0]!.coins
const roundOf = async (id: number) => (await db.select().from(quoteOffs).where(eq(quoteOffs.id, id)))[0]!

/** Answers what is left of the six quotes, with this many right ones first. */
async function play(who: typeof mira, id: number, right: number) {
  const { quotes, books } = await roundOf(id)
  let last: any
  for (const [i, { book }] of quotes.entries()) {
    await next(who, id)
    last = await reply(who, id, i, i < right ? book : (book + 1) % books.length)
  }
  return last.body
}
async function playRound(challenger: typeof mira, opponent: typeof mira, right: [number, number]): Promise<number> {
  const { id } = (await start(challenger, opponent)).body
  await play(challenger, id, right[0])
  await accept(opponent, id)
  await play(opponent, id, right[1])
  for (const player of [challenger, opponent]) await see(player, id)
  return id
}

const gone = { status: 404, body: { errors: { form: 'This round is no longer there.' } } }
const noInvitation = { status: 404, body: { errors: { request: 'This invitation no longer exists.' } } }

describe('picking quotes', () => {
  const book = (id: number, title: string, texts: string[], isbn: string | null = null) =>
    ({ id, title, author: 'Jane Austen', isbn, coverUrl: null, spineColor: '#000000', textColor: '#FFFFFF', quotes: texts })
  const pick = (shelves: ReturnType<typeof book>[][], played = new Map<string, number>()) => {
    const { list, pools } = mergeShelves(shelves)
    return pickQuotes(pools, played).map(({ text, book }) => ({ text, title: list[book]!.title }))
  }

  it('lists each book once from A to Z, also in another edition', () => {
    const { list } = mergeShelves([
      [book(1, 'Persuasion', []), book(2, 'Emma', [])],
      [book(3, 'Emma: A Novel', []), book(4, 'Stolz und Vorurteil', [], '9783150098714'), book(5, 'Pride', [], '9783150098714')],
    ])
    expect(list.map(({ title }) => title)).toEqual(['Emma', 'Persuasion', 'Stolz und Vorurteil'])
  })

  it('takes three of each shelf, and none twice when a lent book is on both', () => {
    const lent = book(1, 'Emma', ['a', 'b', 'c'])
    for (let i = 0; i < 50; i++) {
      const texts = pick([[lent, book(2, 'Persuasion', ['d', 'e', 'f'])], [lent]]).map(({ text }) => text)
      expect(texts.toSorted()).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    }
  })

  it('leaves out words that are in two different books', () => {
    const { pools } = mergeShelves([[book(1, 'Emma', ['The end.', 'x'])], [book(2, 'Persuasion', ['the end'])]])
    expect(pools.map((pool) => [...pool.keys()])).toEqual([['x'], []])
  })

  it('prefers quotes that were not played, then other books, short ones, and none that name their book', () => {
    const theirs = [book(9, 'Lady Susan', ['x', 'y', 'z'])]
    const texts = (shelf: ReturnType<typeof book>[], played?: Map<string, number>) =>
      pick([shelf, theirs], played).map(({ text }) => text).filter((text) => !['x', 'y', 'z'].includes(text)).toSorted()
    for (let i = 0; i < 20; i++) {
      const four = [book(1, 'Emma', ['a', 'b', 'c', 'd'])]
      expect(texts(four, new Map([['b', 3]]))).toEqual(['a', 'c', 'd'])
      // What was played the longest time ago comes first.
      expect(texts(four, new Map([['a', 9], ['b', 3], ['c', 4], ['d', 5]]))).toEqual(['b', 'c', 'd'])
      expect(texts([book(1, 'Emma', ['a', 'b']), book(2, 'Persuasion', ['c']), book(3, 'Sanditon', ['d'])]).slice(1)).toEqual(['c', 'd'])
      expect(texts([book(1, 'Emma', ['a', 'b', 'c', 'l'.repeat(251)])])).toEqual(['a', 'b', 'c'])
      expect(texts([book(1, 'Emma', ['a', 'b', 'c', 'Oh, Emma!'])])).toEqual(['a', 'b', 'c'])
    }
  })
})

describe('a round', () => {
  it('goes from the challenge to the result, and pays the winner', async () => {
    const started = await start(mira, jonas)
    const { id } = started.body
    expect(started.body).toMatchObject({ state: 'play', guessed: [], result: null, friend: { username: 'Jonas' } })
    expect(started.body.books.map(({ title }: any) => title)).toEqual(['Dune', 'Emma', 'Momo', 'Tschick', 'Ulysses'])
    expect(started.body.current.left).toBe(secondsPerQuote * 1000)
    expect((await rivalOf(jonas, mira)).round).toMatchObject({ id, state: 'challenging' })
    expect(await newsOf(jonas)).toEqual([])

    expect(await play(mira, id, 4)).toMatchObject({ state: 'wait', result: null })
    expect((await rivalOf(mira, jonas)).round.state).toBe('wait')
    expect((await newsOf(jonas))[0]).toMatchObject({ kind: 'quote_off_invite', person: { username: 'Mira' }, quoteOff: { id, own: null, theirs: null } })
    // The invitation says nothing about the quotes, the books and the score.
    expect((await view(jonas, id)).body).toMatchObject({ state: 'invited', guessed: [], current: null, books: [], result: null })

    const accepted = (await accept(jonas, id)).body
    expect(accepted).toMatchObject({ state: 'play', guessed: [], current: null, result: null })
    expect(accepted.books).toEqual(started.body.books)
    expect(await newsOf(jonas)).toEqual([])
    const before = await roundOf(id)
    const last = await play(jonas, id, 2)
    expect(last).toMatchObject({ state: 'finished', result: { own: 2, theirs: 4, coins: 0, isPaid: true } })
    // The list of books is shorter now, and comes with it, so that every quote still has its book.
    expect(last.guessed.map(({ right }: any) => last.books[right].title)).toEqual(before.quotes.map(({ book }) => before.books[book]!.title))

    const result = (await view(mira, id)).body
    expect(result.result).toEqual({ own: 4, theirs: 2, coins: 1000, isPaid: true })
    expect(result.guessed).toHaveLength(6)
    for (const [i, { right, chosen, theirs }] of result.guessed.entries()) {
      expect([chosen === right, theirs === right]).toEqual([i < 4, i < 2])
      expect(result.books[right]).toBeDefined()
    }
    // Only the one who sees the result is paid.
    expect([await coinsOf(mira), await coinsOf(jonas)]).toEqual([1000, 1000])
    await see(mira, id)
    expect([await coinsOf(mira), await coinsOf(jonas)]).toEqual([2000, 1000])
    expect((await newsOf(mira))[0]).toMatchObject({ kind: 'quote_off_finished', quoteOff: { id, own: 4, theirs: 2 } })
    expect(await newsOf(jonas)).toEqual([])
    expect(await rivalOf(jonas, mira)).toMatchObject({ round: null, isPaidToday: false, last: { id, own: 2, theirs: 4, isSeen: false } })
    expect((await rivalOf(mira, jonas)).last).toEqual({ id, own: 4, theirs: 2, isSeen: true })
  })

  it.each([
    [[3, 5], [0, 1000]],
    [[3, 3], [500, 500]],
    [[0, 0], [500, 500]],
    [[6, 5], [1500, 0]],
    [[2, 6], [0, 1500]],
    [[6, 6], [1000, 1000]],
  ] as [[number, number], number[]][])('with %j right quotes pays %j coins', async (right, coins) => {
    await playRound(mira, jonas, right)
    expect([(await coinsOf(mira)) - 1000, (await coinsOf(jonas)) - 1000]).toEqual(coins)
  })

  it('only pays a player once a day, whoever starts it', async () => {
    await playRound(mira, jonas, [6, 0])
    const second = await playRound(jonas, mira, [0, 6])
    expect((await view(mira, second)).body.result).toEqual({ own: 6, theirs: 0, coins: 0, isPaid: false })
    expect(await coinsOf(mira)).toBe(2500)
    expect((await view(mira, second)).body.isPaidToday).toBe(true)
    expect((await view(jonas, second)).body.isPaidToday).toBe(false)
    // Still the same day in Berlin, and then the next one.
    setTime('2026-12-24T22:59:00Z')
    await playRound(jonas, mira, [0, 6])
    expect(await coinsOf(mira)).toBe(2500)
    setTime('2026-12-24T23:01:00Z')
    expect((await rivalOf(mira, jonas)).isPaidToday).toBe(false)
    expect((await view(mira, second)).body.isPaidToday).toBe(false)
    await playRound(jonas, mira, [0, 6])
    expect(await coinsOf(mira)).toBe(4000)
  })

  it('never says which book is right before the answer', async () => {
    const { body } = await start(mira, jonas)
    expect(Object.keys(body.current).toSorted()).toEqual(['left', 'text'])
    expect(JSON.stringify(body)).not.toContain('right')
    const { quotes } = await roundOf(body.id)
    const answered = (await reply(mira, body.id, 0, quotes[0]!.book)).body
    expect(answered).toMatchObject({ guessed: [{ right: quotes[0]!.book, chosen: quotes[0]!.book }], current: null })
    // While the friend plays, both only see their own answers.
    await play(mira, body.id, 6)
    await accept(jonas, body.id)
    for (const who of [mira, jonas]) expect(JSON.stringify((await view(who, body.id)).body)).not.toContain('theirs')
  })

  it('counts the first answer to a quote, also from two windows', async () => {
    const { id } = (await start(mira, jonas)).body
    const { quotes } = await roundOf(id)
    await Promise.all([reply(mira, id, 0, quotes[0]!.book), reply(mira, id, 0, null), reply(mira, id, 0, null)])
    expect((await roundOf(id)).challengerAnswers).toHaveLength(1)
    // Without its question, there is no answer.
    await reply(mira, id, 1, 0)
    expect((await roundOf(id)).challengerAnswers).toHaveLength(1)
  })

  it('starts once with two clicks, and also when both challenge each other', async () => {
    const [one, two] = await Promise.all([start(mira, jonas), start(mira, jonas)])
    expect(one.body.id).toBe(two.body.id)
    expect(await start(jonas, mira)).toEqual({ status: 409, body: { errors: { form: 'There already is an open round with Mira.' } } })
  })

  it('refuses strangers, oneself, rounds of others and nonsense', async () => {
    const stranger = { status: 409, body: { errors: { form: 'You can only challenge your friends.' } } }
    expect(await start(jonas, leni)).toEqual(stranger)
    expect(await start(mira, mira)).toEqual(stranger)
    expect((await send(mira, 'POST', 'quote-offs', { friend: 'x' })).status).toBe(400)
    const { id } = (await start(mira, jonas)).body
    expect(await view(leni, id)).toEqual(gone)
    expect(await next(leni, id)).toEqual(gone)
    expect(await reply(leni, id, 0, 0)).toEqual(gone)
    expect(await accept(leni, id)).toEqual(noInvitation)
    expect((await reply(mira, id, 6, 0)).status).toBe(400)
    expect((await reply(mira, id, 0, -1)).status).toBe(400)
    // A book that isn't there is a wrong one. The friend can't answer for the challenger or accept too early.
    expect((await reply(jonas, id, 0, 0)).body.guessed).toEqual([])
    expect(await accept(jonas, id)).toEqual(noInvitation)
    expect((await reply(mira, id, 0, 99)).body.guessed[0].chosen).toBe(null)
  })

  it('needs enough quotes on both shelves', async () => {
    const missing = 'The books of Leni need 3 more quotes.'
    expect(await start(mira, leni)).toEqual({ status: 409, body: { errors: { form: missing } } })
    expect((await rivalOf(mira, leni)).missing).toBe(missing)
    expect((await rivalOf(leni, mira)).missing).toBe('Your books need 3 more quotes.')
    // The same three quotes on both shelves are not enough either.
    for (const { id } of await db.select().from(books).where(eq(books.ownerId, mira.id))) {
      await db.insert(loans).values({ bookId: id, borrowerId: leni.id })
    }
    expect((await rivalOf(leni, mira)).missing).toBe('Your books and those of Mira need 3 more quotes, as some are the same.')
    await createBook(leni, 'Persuasion', ['leni one', 'leni two', 'leni three'])
    expect((await rivalOf(leni, mira)).missing).toBe(null)
    expect((await start(leni, mira)).status).toBe(200)
  })

  it('does not change with the shelves', async () => {
    const { id, books: list } = (await start(mira, jonas)).body
    await db.delete(books)
    expect((await view(mira, id)).body.books).toEqual(list)
    expect((await play(mira, id, 6)).state).toBe('wait')
  })
})

describe('the time for a quote', () => {
  it('goes on when the game is closed, and counts as a wrong answer', async () => {
    const { id } = (await start(mira, jonas)).body
    wait(secondsPerQuote - 8)
    expect((await view(mira, id)).body.current.left).toBe(8000)
    // Asking again doesn't give more time.
    expect((await next(mira, id)).body.current.left).toBe(8000)
    wait(12)
    const { quotes } = await roundOf(id)
    expect((await reply(mira, id, 0, quotes[0]!.book)).body).toMatchObject({ guessed: [{ chosen: null }], current: null })
    // Between two quotes, there is all the time in the world.
    wait(3600)
    expect((await next(mira, id)).body.current.left).toBe(secondsPerQuote * 1000)
  })

  it('gives an answer a moment to arrive', async () => {
    const { id } = (await start(mira, jonas)).body
    const { quotes } = await roundOf(id)
    wait(secondsPerQuote + 1)
    expect((await reply(mira, id, 0, quotes[0]!.book)).body.guessed[0].chosen).toBe(quotes[0]!.book)
  })

  it('ends the last quote although nobody is there', async () => {
    const { id } = (await start(mira, jonas)).body
    const { quotes } = await roundOf(id)
    for (let i = 0; i < 5; i++) {
      await next(mira, id)
      await reply(mira, id, i, quotes[i]!.book)
    }
    await next(mira, id)
    await settleRounds(db)
    expect(await kindsOf(jonas)).toEqual([])
    wait(secondsPerQuote + 10)
    await settleRounds(db)
    expect(await kindsOf(jonas)).toEqual(['quote_off_invite'])
  })
})

describe('an invitation', () => {
  let id: number
  beforeEach(async () => {
    id = (await start(mira, jonas)).body.id
    await play(mira, id, 6)
  })

  it('can be declined, which deletes the answers and tells the challenger', async () => {
    expect((await decline(jonas, id)).status).toBe(204)
    expect(await roundOf(id)).toMatchObject({ state: 'ended', challengerAnswers: [], books: [] })
    expect(await kindsOf(mira)).toEqual(['quote_off_declined'])
    expect(await kindsOf(jonas)).toEqual([])
    expect([await decline(jonas, id), await accept(jonas, id), await view(mira, id)]).toEqual([noInvitation, noInvitation, gone])
    expect(await coinsOf(mira)).toBe(1000)
    expect((await start(jonas, mira)).status).toBe(200)
  })

  it('can be accepted twice, but not declined after that or by the challenger', async () => {
    expect(await decline(mira, id)).toEqual(noInvitation)
    expect([(await accept(jonas, id)).status, (await accept(jonas, id)).status]).toEqual([200, 200])
    expect(await decline(jonas, id)).toEqual(noInvitation)
  })

  it('ends after 5 days without an answer, and the challenger gets to know', async () => {
    wait(days(5) - 60)
    await settleRounds(db)
    expect(await kindsOf(jonas)).toEqual(['quote_off_invite'])
    wait(61)
    await settleRounds(db)
    expect([await kindsOf(mira), await kindsOf(jonas)]).toEqual([['quote_off_expired'], []])
    expect((await rivalOf(mira, jonas)).round).toBe(null)
  })

  it('leaves 1 more day to play, and then missing answers are wrong', async () => {
    wait(days(4))
    await accept(jonas, id)
    const { quotes } = await roundOf(id)
    await next(jonas, id)
    await reply(jonas, id, 0, quotes[0]!.book)
    wait(days(1) - 60)
    await settleRounds(db)
    expect((await roundOf(id)).state).toBe('accepted')
    wait(61)
    // Two at the same time only pay once.
    await Promise.all([settleRounds(db), settleRounds(db)])
    expect(await roundOf(id)).toMatchObject({ state: 'finished', challengerScore: 6, opponentScore: 1 })
    expect([await kindsOf(mira), await kindsOf(jonas)]).toEqual([['quote_off_finished'], ['quote_off_finished']])
    expect(await coinsOf(mira)).toBe(1000)
    await see(mira, id)
    expect(await coinsOf(mira)).toBe(2500)
  })
})

describe('the coins of a day', () => {
  /** What both get for a round, first the challenger. */
  async function coinsFor(challenger: typeof mira, opponent: typeof mira, right: [number, number]) {
    const before = [await coinsOf(challenger), await coinsOf(opponent)]
    await playRound(challenger, opponent, right)
    return [(await coinsOf(challenger)) - before[0]!, (await coinsOf(opponent)) - before[1]!]
  }
  const arePaid = async () => [(await rivalOf(mira, jonas)).isPaidToday, (await rivalOf(jonas, mira)).isPaidToday]

  it('can still be earned by whoever lost the first round', async () => {
    expect(await coinsFor(mira, jonas, [4, 2])).toEqual([1000, 0])
    expect(await arePaid()).toEqual([true, false])
    expect(await coinsFor(mira, jonas, [2, 4])).toEqual([0, 1000])
    expect(await arePaid()).toEqual([true, true])
    const third = await playRound(mira, jonas, [4, 2])
    // Only the winner has missed something.
    expect((await view(mira, third)).body.result).toEqual({ own: 4, theirs: 2, coins: 0, isPaid: false })
    expect((await view(jonas, third)).body.result).toEqual({ own: 2, theirs: 4, coins: 0, isPaid: true })
    expect((await roundOf(third)).paidOn).toBe(null)
    setTime('2026-12-25T12:00:00Z')
    expect(await arePaid()).toEqual([false, false])
    expect(await coinsFor(mira, jonas, [4, 2])).toEqual([1000, 0])
  })

  it('count for each player on their own, also when the other one challenges', async () => {
    expect(await coinsFor(mira, jonas, [2, 4])).toEqual([0, 1000])
    expect(await coinsFor(jonas, mira, [2, 4])).toEqual([0, 1000])
    expect(await coinsFor(jonas, mira, [6, 6])).toEqual([0, 0])
    expect(await coinsFor(mira, jonas, [6, 6])).toEqual([0, 0])
  })

  it('go to only one of two in a tie if the other one already has theirs', async () => {
    expect(await coinsFor(mira, jonas, [4, 2])).toEqual([1000, 0])
    expect(await coinsFor(jonas, mira, [3, 3])).toEqual([500, 0])
    // Less than for a win, but these were the coins of the day.
    expect(await coinsFor(jonas, mira, [6, 0])).toEqual([0, 0])
  })

  it('are earned when the round ends, also if nobody has seen the result', async () => {
    const { id } = (await start(mira, jonas)).body
    await play(mira, id, 4)
    await accept(jonas, id)
    await play(jonas, id, 2)
    expect(await arePaid()).toEqual([true, false])
    expect(await coinsFor(mira, jonas, [5, 0])).toEqual([0, 0])
    // Seen on the next day, it is still the same amount, and that day has its own coins.
    setTime('2026-12-25T12:00:00Z')
    await see(mira, id)
    expect(await coinsOf(mira)).toBe(2000)
    expect(await coinsFor(mira, jonas, [5, 0])).toEqual([1000, 0])
  })

  it('are other ones with another friend', async () => {
    await createBook(leni, 'Persuasion', ['leni one', 'leni two', 'leni three'])
    expect(await coinsFor(mira, jonas, [4, 2])).toEqual([1000, 0])
    expect((await rivalOf(mira, leni)).isPaidToday).toBe(false)
    expect(await coinsFor(leni, mira, [2, 4])).toEqual([0, 1000])
  })

  it('never come twice for a day of the calendar, whatever the time zone is', async () => {
    const playIn = async (zone: string, right: [number, number]) => {
      const { id } = (await send(mira, 'POST', 'quote-offs', { friend: jonas.id, zone })).body
      await play(mira, id, right[0])
      await accept(jonas, id)
      await play(jonas, id, right[1])
      const { challengerCoins, opponentCoins, paidOn } = await roundOf(id)
      return [challengerCoins, opponentCoins, paidOn]
    }
    // It already is the next day there.
    expect(await playIn('Pacific/Kiritimati', [4, 2])).toEqual([1000, 0, '2026-12-25'])
    // An earlier day pays nothing more to Mira, but Jonas has not earned anything yet.
    expect(await playIn('Europe/Berlin', [4, 2])).toEqual([0, 0, null])
    expect(await playIn('Europe/Berlin', [2, 4])).toEqual([0, 1000, '2026-12-24'])
    expect(await playIn('Pacific/Kiritimati', [2, 4])).toEqual([0, 1000, '2026-12-25'])
    setTime('2026-12-25T12:00:00Z')
    expect(await playIn('Europe/Berlin', [3, 3])).toEqual([0, 0, null])
    setTime('2026-12-26T12:00:00Z')
    expect(await playIn('Europe/Berlin', [3, 3])).toEqual([500, 500, '2026-12-26'])
  })
})

describe('the coins', () => {
  /** A tie with 6 of 6 for both, so that everybody has 1,000 coins waiting. */
  async function playUnseen(): Promise<number> {
    const { id } = (await start(mira, jonas)).body
    await play(mira, id, 6)
    await accept(jonas, id)
    await play(jonas, id, 6)
    return id
  }
  const bothCoins = async () => [await coinsOf(mira), await coinsOf(jonas)]

  it('are paid once to each player, when they see the result', async () => {
    const id = await playUnseen()
    // The result is loaded before it is shown.
    await view(mira, id)
    expect(await bothCoins()).toEqual([1000, 1000])
    const answers = await Promise.all([see(jonas, id), see(jonas, id), see(jonas, id)])
    expect(answers.map(({ status }) => status)).toEqual([204, 204, 204])
    expect(await bothCoins()).toEqual([1000, 2000])
    await see(mira, id)
    await see(mira, id)
    expect(await bothCoins()).toEqual([2000, 2000])
    // The number stays in the result.
    expect((await view(mira, id)).body.result.coins).toBe(1000)
  })

  it('are not paid before the end, or to somebody else', async () => {
    const { id } = (await start(mira, jonas)).body
    expect(await see(mira, id)).toEqual(gone)
    await play(mira, id, 6)
    expect([await see(mira, id), await see(jonas, id)]).toEqual([gone, gone])
    await accept(jonas, id)
    await play(jonas, id, 6)
    expect(await see(leni, id)).toEqual(gone)
    expect(await see(mira, 99_999)).toEqual(gone)
    expect([await coinsOf(leni), ...(await bothCoins())]).toEqual([1000, 1000, 1000])
  })

  it('stay in the list until the result was seen, also when there are newer rounds', async () => {
    const id = await playUnseen()
    await see(mira, id)
    const newer = await playRound(mira, jonas, [3, 1])
    expect((await rivalOf(jonas, mira)).last).toEqual({ id, own: 6, theirs: 6, isSeen: false })
    expect((await rivalOf(mira, jonas)).last).toEqual({ id: newer, own: 3, theirs: 1, isSeen: true })
    await see(jonas, id)
    expect((await rivalOf(jonas, mira)).last).toEqual({ id: newer, own: 1, theirs: 3, isSeen: true })
  })

  it('that are still waiting are paid when the friendship ends, and never again', async () => {
    const id = await playUnseen()
    await see(mira, id)
    await removeFriend(db, jonas.id, mira.id)
    expect(await bothCoins()).toEqual([2000, 2000])
    for (const who of [mira, jonas]) expect((await see(who, id)).status).toBe(204)
    expect(await bothCoins()).toEqual([2000, 2000])
  })

  it('that are still waiting are paid to those who remain when an account is deleted', async () => {
    const id = await playUnseen()
    await deleteUser(db, mira.id)
    expect(await coinsOf(jonas)).toBe(2000)
    // The friend is gone, but not the round.
    expect((await see(jonas, id)).status).toBe(204)
    expect(await coinsOf(jonas)).toBe(2000)
  })
})

it('forgets a challenge that is not finished after 5 days, without a word', async () => {
  const { id } = (await start(mira, jonas)).body
  await reply(mira, id, 0, 0)
  wait(days(5) + 1)
  await settleRounds(db)
  expect((await roundOf(id)).state).toBe('ended')
  expect([await kindsOf(mira), await kindsOf(jonas)]).toEqual([[], []])
})

it('ends an open round with the friendship', async () => {
  const { id } = (await start(mira, jonas)).body
  await play(mira, id, 6)
  await removeFriend(db, mira.id, jonas.id)
  expect(await kindsOf(jonas)).toEqual([])
  expect(await accept(jonas, id)).toEqual(noInvitation)
  expect(await coinsOf(mira)).toBe(1000)
})

describe('the leaderboard', () => {
  const short = async (who: typeof mira) =>
    (await leaders(who)).map(({ person, wins, losses, ties, against }: any) => [
      person.username,
      [wins, losses, ties],
      Object.fromEntries(against.map((other: any) => [other.person.username, [other.wins, other.losses, other.ties]])),
    ])

  it('counts everything, but only names people the user knows', async () => {
    await createBook(leni, 'Persuasion', ['leni one', 'leni two', 'leni three'])
    await playRound(mira, jonas, [5, 1])
    await playRound(jonas, mira, [2, 2])
    await playRound(leni, mira, [4, 3])
    expect(await short(mira)).toEqual([
      ['Leni', [1, 0, 0], { Mira: [1, 0, 0] }],
      ['Mira', [1, 1, 1], { Jonas: [1, 0, 1], Leni: [0, 1, 0] }],
      ['Jonas', [0, 1, 1], { Mira: [0, 1, 1] }],
    ])
    // Jonas doesn't know Leni.
    expect(await short(jonas)).toEqual([
      ['Mira', [1, 1, 1], { Jonas: [1, 0, 1] }],
      ['Jonas', [0, 1, 1], { Mira: [0, 1, 1] }],
    ])
  })

  it('has those without a round at its end, and no rounds that were declined', async () => {
    const { id } = (await start(mira, jonas)).body
    await play(mira, id, 6)
    await decline(jonas, id)
    expect(await short(mira)).toEqual([
      ['Jonas', [0, 0, 0], {}],
      ['Leni', [0, 0, 0], {}],
      ['Mira', [0, 0, 0], {}],
    ])
    await playRound(jonas, mira, [6, 0])
    expect((await short(mira)).map(([name]: any) => name)).toEqual(['Jonas', 'Mira', 'Leni'])
  })

  it('keeps the rounds when a friendship ends or an account is deleted, but nothing that was quoted', async () => {
    const id = await playRound(mira, jonas, [5, 1])
    await removeFriend(db, mira.id, jonas.id)
    expect((await short(mira))[0]).toEqual(['Mira', [1, 0, 0], {}])
    await deleteUser(db, jonas.id)
    expect((await short(mira))[0]).toEqual(['Mira', [1, 0, 0], {}])
    expect(await roundOf(id)).toMatchObject({ opponentId: null, quotes: [], books: [], challengerAnswers: [] })
    expect((await view(mira, id)).body).toMatchObject({ friend: null, result: { own: 5, theirs: 1 } })
    await deleteUser(db, mira.id)
    expect(await db.select().from(quoteOffs)).toEqual([])
  })

  it('has no open round of a deleted account', async () => {
    const { id } = (await start(mira, jonas)).body
    await play(mira, id, 6)
    await deleteUser(db, mira.id)
    expect(await newsOf(jonas)).toEqual([])
    expect(await db.select().from(quoteOffs)).toEqual([])
  })
})

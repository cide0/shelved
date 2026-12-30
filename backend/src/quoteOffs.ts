// The quote offs. Whatever changes a round first locks both players and then the round, so that every answer counts only
// once and nothing is paid twice.
import { randomInt } from 'node:crypto'
import { and, desc, eq, gt, inArray, isNull, lt, lte, max, ne, or, sql, type SQL } from 'drizzle-orm'
import type { Person } from '../../shared/friends.ts'
import {
  daysToAccept,
  daysToPlay,
  playedRounds,
  quotesPerRound,
  quotesPerShelf,
  rewards,
  secondsPerQuote,
  winRate,
  type ChoiceBook,
  type Progress,
  type QuoteOff,
  type Ranked,
  type Rival,
  type Score,
} from '../../shared/quoteOffs.ts'
import { personFields } from './accounts.ts'
import { pay } from './coins.ts'
import type { Database } from './database.ts'
import { today } from './days.ts'
import { areSameBook, plainTitle } from './editions.ts'
import { tell, telling } from './events.ts'
import { listFriends, lockPair } from './friends.ts'
import { wordsOf } from './library.ts'
import { notify } from './notifications.ts'
import { books, loans, notifications, quoteOffs, quotes, users } from './schema.ts'

type Round = typeof quoteOffs.$inferSelect
type Role = 'challenger' | 'opponent'

/** An answer needs a moment to arrive. The browser itself stops when the time is over. */
const patience = 3_000
const openStates: Round['state'][] = ['challenging', 'invited', 'accepted']
/** Longer ones can hardly be read in time. */
const shortQuote = 250

const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60_000)

const isBetween = (a: number, b: number) =>
  or(
    and(eq(quoteOffs.challengerId, a), eq(quoteOffs.opponentId, b)),
    and(eq(quoteOffs.challengerId, b), eq(quoteOffs.opponentId, a)),
  )
const isWith = (user: number) => or(eq(quoteOffs.challengerId, user), eq(quoteOffs.opponentId, user))
/** Finished rounds that somebody hasn't seen the result of, and so hasn't got their coins for. */
const isUnseen = and(eq(quoteOffs.state, 'finished'), or(eq(quoteOffs.challengerSeen, false), eq(quoteOffs.opponentSeen, false)))

// ---- Picking the quotes ----

/** A quote that can be picked. The same words are the same quote, wherever they are written down. */
interface Candidate {
  key: string
  text: string
  /** Its place in the list of books. */
  book: number
  namesTitle: boolean
}

interface ShelfBook extends ChoiceBook {
  id: number
  isbn: string | null
  quotes: string[]
}

/** The books on the shelves of these users, also the borrowed ones, with everything that anybody has quoted in them. */
async function loadShelves(db: Database, owners: number[]): Promise<Map<number, ShelfBook[]>> {
  const fields = {
    id: books.id,
    title: books.title,
    author: books.author,
    isbn: books.isbn,
    coverUrl: books.coverUrl,
    spineColor: books.spineColor,
    textColor: books.textColor,
  }
  const [own, borrowed] = await Promise.all([
    db.select({ owner: books.ownerId, book: fields }).from(books).where(inArray(books.ownerId, owners)),
    db
      .select({ owner: loans.borrowerId, book: fields })
      .from(loans)
      .innerJoin(books, eq(books.id, loans.bookId))
      .where(inArray(loans.borrowerId, owners)),
  ])
  const all = [...own, ...borrowed]
  const ids = [...new Set(all.map(({ book }) => book.id))]
  const found = ids.length
    ? await db.select({ book: quotes.bookId, text: quotes.text }).from(quotes).where(inArray(quotes.bookId, ids)).orderBy(quotes.id)
    : []
  const texts = Map.groupBy(found, ({ book }) => book)
  const shelves = new Map<number, ShelfBook[]>(owners.map((owner) => [owner, []]))
  for (const { owner, book } of all) {
    shelves.get(owner)!.push({ ...book, quotes: (texts.get(book.id) ?? []).map(({ text }) => text) })
  }
  return shelves
}

const { compare } = new Intl.Collator('en', { numeric: true })

/** Puts both shelves into one list, where each book is only once, and finds the quotes that each of them has. */
export function mergeShelves(shelves: ShelfBook[][]): { list: ChoiceBook[]; pools: Map<string, Candidate>[] } {
  const works: { book: ShelfBook; place: number }[] = []
  const byTitle = new Map<string, typeof works>()
  const byIsbn = new Map<string, (typeof works)[number]>()
  const workOf = new Map<ShelfBook, (typeof works)[number]>()
  for (const book of shelves.flat()) {
    const title = plainTitle(book.title) || book.title
    const others = byTitle.get(title) ?? []
    const work =
      (book.isbn && byIsbn.get(book.isbn)) ||
      others.find(
        ({ book: other }) =>
          other.id === book.id || (other.title === book.title && other.author === book.author) || areSameBook(other, book),
      )
    const found = work || { book, place: 0 }
    if (!work) {
      works.push(found)
      byTitle.set(title, [...others, found])
    }
    if (book.isbn && !byIsbn.has(book.isbn)) byIsbn.set(book.isbn, found)
    workOf.set(book, found)
  }
  works.sort((a, b) => compare(a.book.title, b.book.title) || compare(a.book.author, b.book.author) || a.book.id - b.book.id)
  works.forEach((work, place) => (work.place = place))

  // Nobody could know which one is meant if the same words are in two different books.
  const placesOf = new Map<string, Set<number>>()
  const pools = shelves.map((shelf) => {
    const pool = new Map<string, Candidate>()
    for (const book of shelf) {
      const { place } = workOf.get(book)!
      const title = wordsOf(book.title).join(' ')
      for (const text of book.quotes) {
        const words = wordsOf(text).join(' ')
        const key = words || text
        placesOf.set(key, (placesOf.get(key) ?? new Set()).add(place))
        const namesTitle = title !== '' && ` ${words} `.includes(` ${title} `)
        if (!pool.has(key)) pool.set(key, { key, text, book: place, namesTitle })
      }
    }
    return pool
  })
  for (const pool of pools) for (const key of [...pool.keys()]) if (placesOf.get(key)!.size > 1) pool.delete(key)
  const list = works.map(({ book: { title, author, coverUrl, spineColor, textColor } }) => ({ title, author, coverUrl, spineColor, textColor }))
  return { list, pools }
}

/** What is missing for a round, from the view of the first one. */
export function findMissing([own, theirs]: Map<string, Candidate>[], friend: string): string | null {
  const more = (count: number) => `${count} more quote${count === 1 ? '' : 's'}`
  if (own!.size < quotesPerShelf) return `Your books need ${more(quotesPerShelf - own!.size)}.`
  if (theirs!.size < quotesPerShelf) return `The books of ${friend} need ${more(quotesPerShelf - theirs!.size)}.`
  // A lent book is on both shelves, with the same quotes.
  const all = new Set([...own!.keys(), ...theirs!.keys()]).size
  return all < quotesPerRound ? `Your books and those of ${friend} need ${more(quotesPerRound - all)}, as some are the same.` : null
}

/**
 * Picks three quotes of each shelf in a random order. What these two have never played comes first, and then what they
 * have played the longest time ago. Quotes that name their book come last, others are from different books if possible,
 * and short ones are better. Expects that there are enough.
 */
export function pickQuotes(
  [first, second]: Map<string, Candidate>[],
  playedIn: Map<string, number>,
  random = (below: number) => randomInt(below),
): { text: string; book: number }[] {
  const picked = new Map<string, Candidate>()
  const rank = ({ key, book, namesTitle, text }: Candidate) => [
    playedIn.get(key) ?? 0,
    Number(namesTitle),
    [...picked.values()].filter((other) => other.book === book).length,
    Number(text.length > shortQuote),
  ]
  const left = (pool: Map<string, Candidate>, without?: string) =>
    [...pool.values()].filter(({ key }) => !picked.has(key) && key !== without)
  for (const pool of [first!, second!]) {
    for (let missing = quotesPerShelf; missing > 0; missing--) {
      // The first shelf leaves enough for the second one, as both can have the same quotes.
      const isPossible = ({ key }: Candidate) => {
        if (pool === second) return true
        const others = left(second!, key)
        const all = new Set([...left(first!, key), ...others].map((other) => other.key))
        return others.length >= quotesPerShelf && all.size >= missing - 1 + quotesPerShelf
      }
      const possible = left(pool).filter(isPossible).map((candidate) => ({ candidate, rank: rank(candidate) }))
      const order = (a: number[], b: number[]) => a.map((value, i) => value - b[i]!).find(Boolean) ?? 0
      const best = possible.reduce((best, other) => (order(other.rank, best.rank) < 0 ? other : best)).rank
      const equal = possible.filter(({ rank }) => order(rank, best) === 0)
      const { candidate } = equal[random(equal.length)]!
      picked.set(candidate.key, candidate)
    }
  }
  const result = [...picked.values()].map(({ text, book }) => ({ text, book }))
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

// ---- Playing ----

const roleOf = (round: Round, user: number): Role | undefined =>
  round.challengerId === user ? 'challenger' : round.opponentId === user ? 'opponent' : undefined
/** Whose turn it is, if it is anybody's. */
const playerOf = ({ state }: Round): Role | undefined =>
  state === 'challenging' ? 'challenger' : state === 'accepted' ? 'opponent' : undefined

async function save(tx: Database, round: Round, changes: Partial<Round>): Promise<Round> {
  await tx.update(quoteOffs).set(changes).where(eq(quoteOffs.id, round.id))
  return { ...round, ...changes }
}

const countRight = ({ quotes }: Round, answers: (number | null)[]) =>
  quotes.filter(({ book }, i) => answers[i] === book).length

/** Nothing of it is left but its quotes, which should not come again soon. */
async function end(tx: Database, round: Round): Promise<Round> {
  await tx.delete(notifications).where(eq(notifications.quoteOffId, round.id))
  for (const id of [round.challengerId, round.opponentId]) if (id) tell(tx, id)
  return save(tx, round, { state: 'ended', askedAt: null, books: [], challengerAnswers: [], opponentAnswers: [] })
}

/** Both have played, or the time for it is over. It says what they get, but they are only paid with `payOut`. */
async function finish(tx: Database, round: Round, tellBoth: boolean): Promise<Round> {
  const [challenger, opponent] = [round.challengerId!, round.opponentId!]
  const scores = [countRight(round, round.challengerAnswers), countRight(round, round.opponentAnswers)] as const
  const day = today(round.zone)
  const paidDays = [await findPaidDay(tx, challenger, opponent), await findPaidDay(tx, opponent, challenger)] as const
  const coinsFor = (own: number, theirs: number, paidDay: string | null) => {
    // Later, and not just another one, so that a different time zone never gives more than the calendar.
    if (paidDay && paidDay >= day) return 0
    return (own > theirs ? rewards.win : own === theirs ? rewards.tie : 0) + (own === quotesPerRound ? rewards.perfect : 0)
  }
  const coins = [coinsFor(scores[0], scores[1], paidDays[0]), coinsFor(scores[1], scores[0], paidDays[1])] as const

  // Only the books that the result shows.
  const used = [...new Set([...round.quotes.map(({ book }) => book), ...round.challengerAnswers, ...round.opponentAnswers])]
    .filter((book) => book !== null)
    .sort((a, b) => a - b)
  const move = (book: number | null) => (book === null ? null : used.indexOf(book))
  const finished = await save(tx, round, {
    state: 'finished',
    askedAt: null,
    quotes: round.quotes.map(({ text, book }) => ({ text, book: used.indexOf(book) })),
    books: used.map((book) => round.books[book]!),
    challengerAnswers: round.challengerAnswers.map(move),
    opponentAnswers: round.opponentAnswers.map(move),
    challengerScore: scores[0],
    opponentScore: scores[1],
    challengerCoins: coins[0],
    opponentCoins: coins[1],
    paidOn: coins[0] || coins[1] ? day : null,
  })
  const about = { kind: 'quote_off_finished', quoteOffId: round.id } as const
  await notify(tx, { ...about, userId: challenger, personId: opponent })
  if (tellBoth) await notify(tx, { ...about, userId: opponent, personId: challenger })
  else tell(tx, opponent)
  return finished
}

/** Pays what a player gets for a finished round, but only once. Expects that the player and then the round are locked. */
async function payOut(tx: Database, round: Round, role: Role): Promise<void> {
  const player = round[`${role}Id`]
  if (round.state !== 'finished' || !player || round[`${role}Seen`]) return
  const coins = round[`${role}Coins`]
  if (coins) await pay(tx, player, coins)
  await save(tx, round, { [`${role}Seen`]: true })
  // The balance and the list of friends are other ones now.
  tell(tx, player)
}

async function addAnswer(tx: Database, round: Round, book: number | null): Promise<Round> {
  const role = playerOf(round)!
  const answers = [...round[`${role}Answers`], book]
  const answered = await save(tx, round, { [`${role}Answers`]: answers, askedAt: null })
  if (answers.length < quotesPerRound) return answered
  if (role === 'opponent') return finish(tx, answered, false)
  const invited = await save(tx, answered, { state: 'invited', expiresAt: inDays(daysToAccept) })
  await notify(tx, {
    userId: round.opponentId!,
    kind: 'quote_off_invite',
    personId: round.challengerId,
    quoteOffId: round.id,
  })
  tell(tx, round.challengerId!)
  return invited
}

/** Does everything that has happened since the last time only because time went by. */
async function settle(tx: Database, round: Round): Promise<Round> {
  if (round.askedAt && round.askedAt.getTime() + secondsPerQuote * 1000 + patience <= Date.now()) {
    round = await addAnswer(tx, round, null)
  }
  if (!openStates.includes(round.state) || round.expiresAt.getTime() > Date.now()) return round
  if (round.state === 'accepted') {
    const missing = Array<null>(quotesPerRound - round.opponentAnswers.length).fill(null)
    return finish(tx, { ...round, opponentAnswers: [...round.opponentAnswers, ...missing] }, true)
  }
  const ended = await end(tx, round)
  if (round.state === 'invited') {
    await notify(tx, { userId: round.challengerId!, kind: 'quote_off_expired', personId: round.opponentId })
  }
  return ended
}

/** Locks the players and the round, and brings it up to date. Returns nothing if it isn't one of this user. */
async function openRound(tx: Database, user: number, id: number): Promise<Round | undefined> {
  const [found] = await tx.select().from(quoteOffs).where(and(eq(quoteOffs.id, id), isWith(user)))
  if (!found) return
  const areLocked = await lockPair(tx, found.challengerId ?? user, found.opponentId ?? user)
  // Somebody whose account is gone can't be locked. Then only a finished round is still there.
  if (openStates.includes(found.state) && !areLocked) return
  const [round] = await tx.select().from(quoteOffs).where(eq(quoteOffs.id, id)).for('update')
  return round && settle(tx, round)
}

function showProgress(round: Round, user: number): Progress | undefined {
  const role = roleOf(round, user)
  if (!role || round.state === 'ended') return
  const other = role === 'challenger' ? 'opponent' : 'challenger'
  const isFinished = round.state === 'finished'
  const isTheirTurn = playerOf(round) === role
  const answers = round[`${role}Answers`]
  const { askedAt } = round
  const [own, theirs, coins] = [round[`${role}Score`]!, round[`${other}Score`]!, round[`${role}Coins`]!]
  return {
    id: round.id,
    state: isFinished ? 'finished' : isTheirTurn ? 'play' : role === 'opponent' && round.state === 'invited' ? 'invited' : 'wait',
    guessed: answers.flatMap((chosen, i) => {
      const quote = round.quotes[i]
      if (!quote) return []
      return [{ text: quote.text, right: quote.book, chosen, ...(isFinished && { theirs: round[`${other}Answers`][i] ?? null }) }]
    }),
    current:
      isTheirTurn && askedAt
        ? {
            text: round.quotes[answers.length]!.text,
            left: Math.max(0, askedAt.getTime() + secondsPerQuote * 1000 - Date.now()),
          }
        : null,
    result: isFinished
      ? // Every win and every tie pays, unless they already had their coins of the day.
        { own, theirs, coins, isPaid: coins > 0 || own < theirs }
      : null,
    ...(isFinished && { books: round.books }),
  }
}

/** The last day on which this user got coins for a round with this friend, if there is any. */
async function findPaidDay(db: Database, user: number, friend: number): Promise<string | null> {
  const { challengerId, opponentId, challengerCoins, opponentCoins, paidOn } = quoteOffs
  const hasCoins = or(
    and(eq(challengerId, user), eq(opponentId, friend), gt(challengerCoins, 0)),
    and(eq(opponentId, user), eq(challengerId, friend), gt(opponentCoins, 0)),
  )
  return (await db.select({ day: max(paidOn) }).from(quoteOffs).where(hasCoins))[0]?.day ?? null
}

async function show(db: Database, round: Round, user: number): Promise<QuoteOff | undefined> {
  const progress = showProgress(round, user)
  if (!progress) return
  const friendId = round.challengerId === user ? round.opponentId : round.challengerId
  const [friend = null] = friendId ? await db.select(personFields).from(users).where(eq(users.id, friendId)) : []
  const paidDay = friendId && (await findPaidDay(db, user, friendId))
  const isPaidToday = Boolean(paidDay && paidDay >= today(round.zone))
  // The books only say something to those who play, or have played.
  return { ...progress, friend, isPaidToday, books: progress.state === 'invited' ? [] : round.books }
}

/** Starts a round with a friend and shows its first quote. Returns what is wrong as a text. */
export const challenge = (db: Database, user: number, friend: number, zone: string): Promise<QuoteOff | string> =>
  telling(db, async (tx) => {
    if (user === friend || !(await lockPair(tx, user, friend))) return noFriend
    const person = (await listFriends(tx, user)).find(({ id }) => id === friend)
    if (!person) return noFriend
    const [open] = await tx
      .select()
      .from(quoteOffs)
      .where(and(isBetween(user, friend), inArray(quoteOffs.state, openStates)))
      .for('update')
    const before = open && (await settle(tx, open))
    if (before && openStates.includes(before.state)) {
      // The same click may have arrived twice.
      if (before.state === 'challenging' && before.challengerId === user) return (await show(tx, before, user))!
      return `There already is an open round with ${person.username}.`
    }

    const shelves = await loadShelves(tx, [user, friend])
    const { list, pools } = mergeShelves([shelves.get(user)!, shelves.get(friend)!])
    const missing = findMissing(pools, person.username)
    if (missing) return missing
    const earlier = await tx.select({ id: quoteOffs.id, quotes: quoteOffs.quotes }).from(quoteOffs).where(isBetween(user, friend)).orderBy(quoteOffs.id)
    const playedIn = new Map(
      earlier.flatMap(({ id, quotes }) => quotes.map(({ text }) => [wordsOf(text).join(' ') || text, id] as const)),
    )
    const [round] = await tx
      .insert(quoteOffs)
      .values({
        challengerId: user,
        opponentId: friend,
        state: 'challenging',
        quotes: pickQuotes(pools, playedIn),
        books: list,
        askedAt: new Date(),
        expiresAt: inDays(daysToAccept),
        zone,
      })
      .returning()
    // They can't challenge the user now.
    tell(tx, friend)
    return (await show(tx, round!, user))!
  })

export const noFriend = 'You can only challenge your friends.'

export const findRound = (db: Database, user: number, id: number): Promise<QuoteOff | undefined> =>
  telling(db, async (tx) => {
    const round = await openRound(tx, user, id)
    return round && show(tx, round, user)
  })

/** Shows the next quote, and its time begins. Can be repeated, which doesn't give more time. */
export const askNext = (db: Database, user: number, id: number): Promise<Progress | undefined> =>
  telling(db, async (tx) => {
    let round = await openRound(tx, user, id)
    if (!round) return
    const role = playerOf(round)
    if (role && roleOf(round, user) === role && !round.askedAt) round = await save(tx, round, { askedAt: new Date() })
    return showProgress(round, user)
  })

/**
 * Saves the answer to this quote, or null if the time is over. Only the first one counts, also from another window. A
 * book that is not in the list counts as none.
 */
export const answer = (db: Database, user: number, id: number, quote: number, book: number | null): Promise<Progress | undefined> =>
  telling(db, async (tx) => {
    let round = await openRound(tx, user, id)
    if (!round) return
    const role = playerOf(round)
    if (role && roleOf(round, user) === role && round.askedAt && round[`${role}Answers`].length === quote) {
      round = await addAnswer(tx, round, book !== null && round.books[book] ? book : null)
    }
    return showProgress(round, user)
  })

/** The result is shown to the user, who gets their coins now. Can be repeated. Returns false if there is no result. */
export const seeResult = (db: Database, user: number, id: number): Promise<boolean> =>
  telling(db, async (tx) => {
    const round = await openRound(tx, user, id)
    if (round?.state !== 'finished') return false
    await payOut(tx, round, roleOf(round, user)!)
    return true
  })

/** Accepts an invitation. Can be repeated. Returns nothing if there is none any longer. */
export const acceptInvitation = (db: Database, user: number, id: number): Promise<QuoteOff | undefined> =>
  telling(db, async (tx) => {
    let round = await openRound(tx, user, id)
    if (!round || roleOf(round, user) !== 'opponent') return
    if (round.state === 'invited') {
      round = await save(tx, round, { state: 'accepted', expiresAt: inDays(daysToPlay) })
      await tx.delete(notifications).where(eq(notifications.quoteOffId, id))
      for (const player of [user, round.challengerId!]) tell(tx, player)
    }
    return round.state === 'accepted' ? show(tx, round, user) : undefined
  })

/** Returns false if there is no invitation any longer. */
export const declineInvitation = (db: Database, user: number, id: number): Promise<boolean> =>
  telling(db, async (tx) => {
    const round = await openRound(tx, user, id)
    if (round?.state !== 'invited' || roleOf(round, user) !== 'opponent') return false
    await end(tx, round)
    await notify(tx, { userId: round.challengerId!, kind: 'quote_off_declined', personId: user })
    return true
  })

// ---- What others do ----

/**
 * For the end of a friendship. Nothing may lead to a result any longer that they haven't seen yet, so they get their coins
 * now. Expects that both are locked.
 */
export async function endRoundBetween(tx: Database, a: number, b: number): Promise<void> {
  const open = await tx.select().from(quoteOffs).where(and(isBetween(a, b), inArray(quoteOffs.state, openStates))).for('update')
  for (const round of open) await end(tx, round)
  const unseen = await tx.select().from(quoteOffs).where(and(isBetween(a, b), isUnseen)).for('update')
  for (const round of unseen) for (const role of ['challenger', 'opponent'] as const) await payOut(tx, round, role)
}

/** All others who may get coins from `forgetRounds`, and have to be locked for it. */
export async function findUnpaid(tx: Database, user: number): Promise<number[]> {
  const { challengerId, opponentId } = quoteOffs
  const unseen = await tx.select({ challengerId, opponentId }).from(quoteOffs).where(and(isWith(user), isUnseen))
  return unseen.flatMap((round) => [round.challengerId, round.opponentId]).filter((id) => id !== null && id !== user) as number[]
}

/**
 * Before an account is deleted. The finished rounds stay for the leaderboard of the others, but only with their scores.
 * Whoever hasn't seen a result gets their coins now. Expects that the user and those of `findUnpaid` are locked. Returns
 * those whose open rounds end with it.
 */
export async function forgetRounds(tx: Database, user: number): Promise<number[]> {
  const open = await tx
    .delete(quoteOffs)
    .where(and(isWith(user), ne(quoteOffs.state, 'finished')))
    .returning({ challenger: quoteOffs.challengerId, opponent: quoteOffs.opponentId })
  const unseen = await tx.select().from(quoteOffs).where(and(isWith(user), isUnseen)).for('update')
  for (const round of unseen) await payOut(tx, round, roleOf(round, user) === 'challenger' ? 'opponent' : 'challenger')
  // Nobody is left who could count them.
  await tx.delete(quoteOffs).where(and(isWith(user), or(isNull(quoteOffs.challengerId), isNull(quoteOffs.opponentId))))
  await tx
    .update(quoteOffs)
    .set({ quotes: [], books: [], challengerAnswers: [], opponentAnswers: [] })
    .where(isWith(user))
  return open.flatMap(({ challenger, opponent }) => [challenger, opponent]).filter((id) => id !== null && id !== user) as number[]
}

/** Runs again and again, as rounds also go on when nobody has the app open. */
export async function settleRounds(db: Database): Promise<void> {
  const now = Date.now()
  const isOver: SQL | undefined = or(
    lte(quoteOffs.expiresAt, new Date(now)),
    lt(quoteOffs.askedAt, new Date(now - secondsPerQuote * 1000 - patience)),
  )
  const list = await db
    .select({ id: quoteOffs.id, challenger: quoteOffs.challengerId })
    .from(quoteOffs)
    .where(and(inArray(quoteOffs.state, openStates), isOver))
  for (const { id, challenger } of list) if (challenger) await telling(db, (tx) => openRound(tx, challenger, id))
}

// ---- The lists ----

/** All friends, with the open round and the last result of each. One that the user hasn't seen yet comes first. */
export async function listRivals(db: Database, user: number, zone: string): Promise<Rival[]> {
  const friends = await listFriends(db, user)
  if (!friends.length) return []
  const { id, state, challengerId, opponentId, challengerScore, opponentScore, challengerCoins, opponentCoins, challengerSeen, opponentSeen, expiresAt, paidOn } = quoteOffs
  const [rounds, shelves] = await Promise.all([
    db
      .select({ id, state, challengerId, opponentId, challengerScore, opponentScore, challengerCoins, opponentCoins, challengerSeen, opponentSeen, expiresAt, paidOn })
      .from(quoteOffs)
      .where(and(isWith(user), ne(state, 'ended')))
      .orderBy(desc(id)),
    loadShelves(db, [user, ...friends.map(({ id }) => id)]),
  ])
  const day = today(zone)
  return friends.map((person) => {
    const isOwn = (round: (typeof rounds)[number]) => round.challengerId === user
    const shared = rounds.filter((round) => (isOwn(round) ? round.opponentId : round.challengerId) === person.id)
    const open = shared.find((round) => openStates.includes(round.state))
    const hasSeen = (round: (typeof rounds)[number]) => (isOwn(round) ? round.challengerSeen : round.opponentSeen)
    const coinsOf = (round: (typeof rounds)[number]) => (isOwn(round) ? round.challengerCoins : round.opponentCoins) ?? 0
    const finished = shared.filter((round) => round.state === 'finished')
    const last = finished.find((round) => !hasSeen(round)) ?? finished[0]
    const stateOf = (round: (typeof rounds)[number]) => {
      if (isOwn(round)) return round.state === 'challenging' ? 'play' : 'wait'
      return round.state === 'challenging' ? 'challenging' : round.state === 'invited' ? 'invited' : 'play'
    }
    return {
      person,
      round: open ? { id: open.id, state: stateOf(open), until: open.expiresAt.toISOString() } : null,
      missing: findMissing(mergeShelves([shelves.get(user)!, shelves.get(person.id)!]).pools, person.username),
      isPaidToday: shared.some((round) => coinsOf(round) > 0 && round.paidOn !== null && round.paidOn >= day),
      last: last
        ? {
            id: last.id,
            own: (isOwn(last) ? last.challengerScore : last.opponentScore)!,
            theirs: (isOwn(last) ? last.opponentScore : last.challengerScore)!,
            isSeen: hasSeen(last),
          }
        : null,
    }
  })
}

/** The user and their friends. All rounds of everybody count, but only people the user knows are named. */
export async function listLeaders(db: Database, user: number): Promise<Ranked[]> {
  const [friends, [self]] = await Promise.all([
    listFriends(db, user),
    db.select(personFields).from(users).where(eq(users.id, user)),
  ])
  const everyone: Person[] = [self!, ...friends]
  const ids = everyone.map(({ id }) => id)
  const { challengerId, opponentId, challengerScore, opponentScore } = quoteOffs
  const count = (is: SQL) => sql<number>`(count(*) filter (where ${is}))::integer`
  const rounds = await db
    .select({
      challenger: challengerId,
      opponent: opponentId,
      won: count(sql`${challengerScore} > ${opponentScore}`),
      lost: count(sql`${challengerScore} < ${opponentScore}`),
      ties: count(sql`${challengerScore} = ${opponentScore}`),
    })
    .from(quoteOffs)
    .where(and(eq(quoteOffs.state, 'finished'), or(inArray(challengerId, ids), inArray(opponentId, ids))))
    .groupBy(challengerId, opponentId)

  const ranked = everyone.map((person) => {
    const total: Score = { wins: 0, losses: 0, ties: 0 }
    const against = new Map<number, Score>()
    for (const { challenger, opponent, won, lost, ties } of rounds) {
      if (challenger !== person.id && opponent !== person.id) continue
      const isOwn = challenger === person.id
      const other = isOwn ? opponent : challenger
      const score = { wins: isOwn ? won : lost, losses: isOwn ? lost : won, ties }
      const known = other === null ? undefined : (against.get(other) ?? { wins: 0, losses: 0, ties: 0 })
      if (known) against.set(other!, known)
      for (const sum of known ? [total, known] : [total]) {
        sum.wins += score.wins
        sum.losses += score.losses
        sum.ties += score.ties
      }
    }
    return {
      person,
      ...total,
      against: everyone.flatMap((other) => (against.has(other.id) ? [{ person: other, ...against.get(other.id)! }] : [])),
    }
  })
  return ranked.sort(
    (a, b) =>
      Number(playedRounds(b) > 0) - Number(playedRounds(a) > 0) ||
      b.wins - a.wins ||
      winRate(b) - winRate(a) ||
      compare(a.person.username, b.person.username),
  )
}

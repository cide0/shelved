// Tells the open pages of a user that something is new for them, so that they load it again. It never says what it is.
// All pages are connected to this one process, as the app never runs more than once.
import type { Response } from 'express'
import type { News } from '../../shared/friends.ts'
import type { Database } from './database.ts'

/** More than anybody has in view at the same time, as a page that can't be seen ends its connection. */
const maxStreams = 10
/** Otherwise, what is between the app and the browser could end a connection on which nothing happens. */
const heartbeat = 25_000

const streams = new Map<number, Set<Response>>()

/** Answers with a stream of server-sent events, which stays open. */
export function openStream(user: number, response: Response): void {
  const open = streams.get(user) ?? new Set()
  // The oldest one. It may belong to a phone that has lost its connection without a word.
  if (open.size >= maxStreams) end(user, open.values().next().value!)
  // It may have been the last one, and is taken out of the map then.
  streams.set(user, open.add(response))
  // Without the first header, a proxy could collect the events first. The other one lets the app stop at once.
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no', Connection: 'close' })
  // How long the browser waits before it connects again.
  response.write('retry: 2000\n\n')
  const beat = setInterval(() => response.write(':\n\n'), heartbeat)
  response.on('close', () => {
    clearInterval(beat)
    forget(user, response)
  })
}

function forget(user: number, response: Response): void {
  const open = streams.get(user)
  open?.delete(response)
  if (open?.size === 0) streams.delete(user)
}

function end(user: number, response: Response): void {
  forget(user, response)
  response.end()
}

/**
 * For every login that has ended. It is not only the stream of this login: browsers connect again by themselves, and
 * only those that are still logged in get a new one.
 */
export function endStreams(user: number): void {
  for (const response of [...(streams.get(user) ?? [])]) end(user, response)
}

/** The app stops, which would otherwise wait for them. */
export function endAllStreams(): void {
  for (const user of [...streams.keys()]) endStreams(user)
}

function send(user: number, news: News): void {
  for (const response of streams.get(user) ?? []) response.write(`data: ${news}\n\n`)
}

/** What a transaction has to tell when it is saved. */
const waiting = new WeakMap<Database, Map<number, News>>()

/** Like db.transaction, but it can `tell`. */
export async function telling<Result>(db: Database, action: (tx: Database) => Promise<Result>): Promise<Result> {
  const all = new Map<number, News>()
  const result = await db.transaction((tx) => {
    waiting.set(tx, all)
    return action(tx)
  })
  for (const [user, news] of all) send(user, news)
  return result
}

/**
 * Tells all open pages of a user, on all of their devices. In a transaction, use `telling` for it: the pages are only told
 * when everything is saved, as they would load the old state otherwise.
 */
export function tell(db: Database, user: number, news: News = 'news'): void {
  const all = waiting.get(db)
  if (!all) send(user, news)
  else if (all.get(user) !== 'loans') all.set(user, news)
}

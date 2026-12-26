import { randomInt } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { prices, type Bought } from '../../shared/shop.ts'
import { allChances, prizes, type Prize, type SpinResult, type Spins } from '../../shared/wheel.ts'
import { lockUser } from './books.ts'
import { pay, takeCoins } from './coins.ts'
import type { Database } from './database.ts'
import { users } from './schema.ts'

/** Whether it is the name of a time zone, such as "Europe/Berlin". An offset like "+02:00" is none. */
export function isTimeZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || !/^[a-z]/i.test(zone)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

const now = (zone: string) => Temporal.Instant.fromEpochMilliseconds(Date.now()).toZonedDateTimeISO(zone)

/** A new free spin needs a later day than the last one, so changing the time zone never gives more than the calendar. */
function timeUntilFree(lastSpin: string | null, zone: string): number {
  if (!lastSpin) return 0
  const nextDay = Temporal.PlainDate.from(lastSpin).add({ days: 1 })
  return Math.max(0, nextDay.toZonedDateTime(zone).epochMilliseconds - Date.now())
}

/** The field that a number below the sum of all chances belongs to. */
export const drawPrize = (value: number): Prize => prizes.find(({ chance }) => (value -= chance) < 0)!

async function findUser(db: Database, id: number) {
  const { lastSpin, respins, coins } = users
  return (await db.select({ lastSpin, respins, coins }).from(users).where(eq(users.id, id)))[0]!
}

export async function findSpins(db: Database, user: number, zone: string): Promise<Spins> {
  const { lastSpin, respins } = await findUser(db, user)
  return { wait: timeUntilFree(lastSpin, zone), respins }
}

/** Buys one more spin, which is kept like a won one. Returns nothing if there are too few coins. */
export const buySpin = (db: Database, user: number, zone: string): Promise<(Spins & Bought) | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, user)
    if (!(await takeCoins(tx, user, prices.spin))) return
    await tx.update(users).set({ respins: sql`${users.respins} + 1` }).where(eq(users.id, user))
    const { coins } = await findUser(tx, user)
    return { coins, ...(await findSpins(tx, user, zone)) }
  })

/** Takes a spin and saves what it wins, all at once. The free one goes first. Returns nothing if there is none left. */
export const spin = (
  db: Database,
  user: number,
  zone: string,
  value = randomInt(allChances),
): Promise<SpinResult | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, user)
    const { lastSpin, respins } = await findUser(tx, user)
    const isFree = timeUntilFree(lastSpin, zone) === 0
    if (!isFree && respins === 0) return
    const prize = drawPrize(value)
    await tx
      .update(users)
      .set({
        lastSpin: isFree ? now(zone).toPlainDate().toString() : lastSpin,
        respins: respins - (isFree ? 0 : 1) + prize.respins,
      })
      .where(eq(users.id, user))
    await pay(tx, user, prize.coins)
    const { coins } = await findUser(tx, user)
    return { prize: prize.id, coins, ...(await findSpins(tx, user, zone)) }
  })

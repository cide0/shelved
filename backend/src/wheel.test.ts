import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { allBookmarksCoins, allChances, exclusive, prizes, type SpinResult } from '../../shared/wheel.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { isTimeZone } from './days.ts'
import { users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'
import { drawPrize, findSpins, spin } from './wheel.ts'

const berlin = 'Europe/Berlin'
const hour = 3_600_000
/** Numbers for the draw that belong to these fields. */
const fieldOf = (id: string) =>
  prizes.slice(0, prizes.findIndex((prize) => prize.id === id)).reduce((sum, { chance }) => sum + chance, 0)
const respinsField = fieldOf('respins')
const jackpot = fieldOf('coins-7500')
const nothing = fieldOf('nothing-a')

let db: Database
let mira: number

const createUser = async (username: string) =>
  (await db.insert(users).values({ username, passwordHash: 'x' }).returning())[0]!.id
const saved = async () => {
  const [{ lastSpin, respins, coins }] = (await db.select().from(users).where(eq(users.id, mira))) as [typeof users.$inferSelect]
  return { lastSpin, respins, coins }
}
const setTime = (time: string) => vi.setSystemTime(new Date(time))

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  vi.useFakeTimers({ toFake: ['Date'] })
  setTime('2026-12-24T12:00:00Z')
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the draw', () => {
  it('gives every field the part of the numbers that is its chance', () => {
    const counts = new Map<string, number>()
    for (let value = 0; value < allChances; value++) {
      const { id } = drawPrize(value)
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    expect([...counts]).toEqual(prizes.map(({ id, chance }) => [id, chance]))
  })

  it('has the chances and the average win that were planned', () => {
    const percent = (fits: (prize: (typeof prizes)[number]) => boolean) =>
      Number(((prizes.filter(fits).reduce((sum, { chance }) => sum + chance, 0) / allChances) * 100).toFixed(1))
    expect(percent(({ coins }) => coins === 500)).toBe(39.9)
    expect(percent(({ tier }) => tier === 'none')).toBe(30.5)
    expect(percent(({ coins }) => coins === 2500)).toBe(11.6)
    expect(percent(({ coins }) => coins === 5000)).toBe(7.2)
    expect(percent(({ coins }) => coins === 7500)).toBe(3.9)
    expect(percent(({ respins }) => respins === 3)).toBe(3.9)
    // The rarest of all.
    expect(percent(({ id }) => id === exclusive)).toBe(2.9)
    expect(Math.round(prizes.reduce((sum, { coins, chance }) => sum + coins * chance, 0) / allChances)).toBe(1144)
  })
})

describe('spinning', () => {
  it('pays the prize at once and says what is left', async () => {
    expect(await findSpins(db, mira, berlin)).toEqual({ wait: 0, respins: 0 })
    expect(await spin(db, mira, berlin, jackpot)).toEqual({
      prize: 'coins-7500', coins: 8500, wait: 11 * hour, respins: 0,
    })
    expect(await saved()).toEqual({ lastSpin: '2026-12-24', respins: 0, coins: 8500 })
  })

  it('takes nothing without a spin left', async () => {
    await spin(db, mira, berlin, nothing)
    expect(await spin(db, mira, berlin, jackpot)).toBeUndefined()
    expect(await saved()).toEqual({ lastSpin: '2026-12-24', respins: 0, coins: 1000 })
  })

  it('keeps won respins and uses the free spin first', async () => {
    expect(await spin(db, mira, berlin, respinsField)).toMatchObject({ prize: 'respins', respins: 3 })
    expect(await spin(db, mira, berlin, nothing)).toMatchObject({ respins: 2 })
    expect(await spin(db, mira, berlin, respinsField)).toMatchObject({ respins: 4 })
    setTime('2027-03-01T12:00:00Z')
    expect(await findSpins(db, mira, berlin)).toEqual({ wait: 0, respins: 4 })
    expect(await spin(db, mira, berlin, nothing)).toMatchObject({ respins: 4, wait: 11 * hour })
    expect(await spin(db, mira, berlin, nothing)).toMatchObject({ respins: 3 })
  })

  it('changes nothing for anybody else', async () => {
    const jonas = await createUser('Jonas')
    await spin(db, mira, berlin, jackpot)
    expect(await findSpins(db, jonas, berlin)).toEqual({ wait: 0, respins: 0 })
  })
})

describe('the free spin', () => {
  it.each([
    ['Berlin', berlin, '2026-12-24T22:59:59.999Z', '2026-12-24T23:00:00Z'],
    ['New York', 'America/New_York', '2026-12-25T04:59:59.999Z', '2026-12-25T05:00:00Z'],
    ['Kathmandu', 'Asia/Kathmandu', '2026-12-24T18:14:59.999Z', '2026-12-24T18:15:00Z'],
    // The clocks change at 2 or 3 o'clock on these days, which have 23 and 25 hours.
    ['Berlin before the short day', berlin, '2027-03-27T22:59:59.999Z', '2027-03-27T23:00:00Z'],
    ['Berlin at the end of the short day', berlin, '2027-03-28T21:59:59.999Z', '2027-03-28T22:00:00Z'],
    ['Berlin at the end of the long day', berlin, '2026-10-25T22:59:59.999Z', '2026-10-25T23:00:00Z'],
    // Here, the day of the change starts at 1 o'clock.
    ['Beirut without a midnight', 'Asia/Beirut', '2027-03-27T21:59:59.999Z', '2027-03-27T22:00:00Z'],
  ])('comes back at midnight in %s', async (_name, zone, before, midnight) => {
    setTime(before)
    await spin(db, mira, zone, nothing)
    expect(await findSpins(db, mira, zone)).toEqual({ wait: 1, respins: 0 })
    expect(await spin(db, mira, zone, nothing)).toBeUndefined()
    setTime(midnight)
    expect(await findSpins(db, mira, zone)).toEqual({ wait: 0, respins: 0 })
    expect(await spin(db, mira, zone, nothing)).toBeDefined()
    expect(await spin(db, mira, zone, nothing)).toBeUndefined()
  })

  it.each([
    ['23 hours', '2027-03-27T23:00:00Z', 23],
    ['25 hours', '2026-10-24T22:00:00Z', 25],
  ])('takes %s when the clocks change', async (_name, midnight, hours) => {
    setTime(midnight)
    expect(await spin(db, mira, berlin, nothing)).toMatchObject({ wait: hours * hour })
  })

  it('is never there twice for the same day after a change of the time zone', async () => {
    // It is the 25th on Kiritimati already, and still the 24th everywhere else.
    await spin(db, mira, 'Pacific/Kiritimati', nothing)
    expect(await saved()).toMatchObject({ lastSpin: '2026-12-25' })
    for (const zone of [berlin, 'Pacific/Pago_Pago', 'Pacific/Kiritimati']) {
      expect(await spin(db, mira, zone, nothing)).toBeUndefined()
    }
    // The countdown goes to the end of the 25th in Berlin.
    expect(await findSpins(db, mira, berlin)).toEqual({ wait: 35 * hour, respins: 0 })
    // In Berlin, the 25th is over too soon for another one.
    setTime('2026-12-25T22:59:59Z')
    expect(await spin(db, mira, berlin, nothing)).toBeUndefined()
    setTime('2026-12-25T23:00:00Z')
    expect(await spin(db, mira, berlin, nothing)).toBeDefined()
  })
})

it.each([berlin, 'UTC', 'America/Argentina/Buenos_Aires', 'Etc/GMT+12'])('knows the time zone %s', (zone) => {
  expect(isTimeZone(zone)).toBe(true)
})
it.each([undefined, null, '', 1, {}, [berlin], '+02:00', 'Mars/Olympus', 'Etc/Unknown', '2026-12-24T00:00[Europe/Berlin]'])(
  'refuses the time zone %j',
  (zone) => {
    expect(isTimeZone(zone)).toBe(false)
  },
)

describe('the calls', () => {
  let server: Server
  let url: string
  let cookie: string

  beforeEach(async () => {
    cookie = `shelved_session=${await createSession(db, mira)}`
    const app = createApp({ db, captcha: createCaptcha() })
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve())
    })
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterEach(() => {
    server.closeAllConnections()
    server.close()
  })

  const read = (query: string) => fetch(`${url}/api/wheel${query}`, { headers: { cookie } })
  const send = (fields: object) =>
    fetch(`${url}/api/wheel/spin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: url, cookie },
      body: JSON.stringify(fields),
    })

  it('need a login', async () => {
    cookie = ''
    expect((await read(`?zone=${berlin}`)).status).toBe(401)
    expect((await send({ zone: berlin })).status).toBe(401)
  })

  it('refuse a missing or unknown time zone and keep the spin', async () => {
    for (const response of [await read(''), await read('?zone=Mars'), await send({}), await send({ zone: '+02:00' })]) {
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ errors: { form: 'The time zone of your device is not known.' } })
    }
    expect(await saved()).toEqual({ lastSpin: null, respins: 0, coins: 1000 })
  })

  it('draw the prize themselves, whatever a browser sends', async () => {
    await db.update(users).set({ respins: 30 })
    for (let i = 0; i < 25; i++) {
      const before = await saved()
      const response = await send({ zone: berlin, value: jackpot, prize: 'coins-7500', coins: 7500, respins: 99 })
      const { prize: id, bookmark, ...rest } = (await response.json()) as SpinResult
      const prize = prizes.find((each) => each.id === id)!
      expect(rest).toEqual({
        coins: before.coins + (id === exclusive && !bookmark ? allBookmarksCoins : prize.coins),
        respins: before.respins + prize.respins - (i ? 1 : 0),
        wait: 11 * hour,
      })
      expect(await saved()).toMatchObject({ coins: rest.coins, respins: rest.respins })
    }
  })

  it('use one spin only once for clicks at the same moment', async () => {
    // Without a prize that would give new spins.
    let answers: Response[]
    do {
      await db.update(users).set({ lastSpin: null, respins: 1, coins: 1000 })
      answers = await Promise.all(Array.from({ length: 6 }, () => send({ zone: berlin })))
    } while ((await saved()).respins > 0 || answers.filter(({ ok }) => ok).length > 2)
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 200, 409, 409, 409, 409])
    expect(await answers.find(({ status }) => status === 409)!.json()).toEqual({
      errors: { form: 'You have no spins left.' },
    })
  })
})

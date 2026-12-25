import { solveChallenge, type Challenge } from 'altcha-lib'
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCaptcha } from './captcha.ts'

const easy = { cost: 1, maxCounter: 20 }

const encode = (content: unknown) => Buffer.from(JSON.stringify(content)).toString('base64')

async function solve(challenge: Challenge) {
  return { challenge, solution: await solveChallenge({ challenge, deriveKey }) }
}

afterEach(() => vi.useRealTimers())

describe('captcha', () => {
  it('accepts a solved challenge', async () => {
    const captcha = createCaptcha(easy)
    expect(await captcha.check(encode(await solve(await captcha.challenge())))).toBeTruthy()
  })

  it('accepts each solved challenge only once', async () => {
    const captcha = createCaptcha(easy)
    const payload = encode(await solve(await captcha.challenge()))
    const [first, second] = [await captcha.check(payload), await captcha.check(payload)]
    expect(captcha.use(first!)).toBe(true)
    expect(captcha.use(second!)).toBe(false)
    expect(await captcha.check(payload)).toBeUndefined()
  })

  it('refuses a wrong solution', async () => {
    const captcha = createCaptcha(easy)
    const { challenge, solution } = await solve(await captcha.challenge())
    const wrong = { ...solution, derivedKey: '00'.repeat(32) }
    expect(await captcha.check(encode({ challenge, solution: wrong }))).toBeUndefined()
    expect(await captcha.check(encode({ challenge }))).toBeUndefined()
  })

  it('refuses an expired challenge', async () => {
    const captcha = createCaptcha(easy)
    const payload = encode(await solve(await captcha.challenge()))
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 9 * 60_000 })
    expect(await captcha.check(payload)).toBeTruthy()
    vi.setSystemTime(Date.now() + 2 * 60_000)
    expect(await captcha.check(payload)).toBeUndefined()
  })

  it('refuses a challenge that was changed, such as one with a later expiry', async () => {
    const captcha = createCaptcha(easy)
    const { challenge, solution } = await solve(await captcha.challenge())
    const parameters = { ...challenge.parameters, expiresAt: challenge.parameters.expiresAt! + 60 }
    expect(
      await captcha.check(encode({ challenge: { ...challenge, parameters }, solution })),
    ).toBeUndefined()
  })

  it('refuses a challenge from somewhere else, such as from before a restart', async () => {
    const payload = encode(await solve(await createCaptcha(easy).challenge()))
    expect(await createCaptcha(easy).check(payload)).toBeUndefined()
  })

  it.each([
    ['nothing', undefined],
    ['an empty text', ''],
    ['something that is no text', { challenge: {} }],
    ['nonsense', 'nonsense'],
    ['null', encode(null)],
    ['an empty object', encode({})],
    ['a challenge without parameters', encode({ challenge: {}, solution: {} })],
    ['a signature that is no text', encode({ challenge: { parameters: {}, signature: [1] } })],
  ])('refuses %s', async (_name, payload) => {
    expect(await createCaptcha(easy).check(payload)).toBeUndefined()
  })
})

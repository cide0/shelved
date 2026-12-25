import { randomBytes } from 'node:crypto'
import { createChallenge, randomInt, verifySolution, type Challenge } from 'altcha-lib'
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2'

const lifetime = 10 * 60_000

export type Captcha = ReturnType<typeof createCaptcha>

/**
 * ALTCHA: the browser solves a small calculation, which makes it expensive to create many accounts.
 *
 * The secrets and the used challenges are only kept in memory. After a restart, no older challenge
 * is valid any more, so none of them can be used twice.
 */
export function createCaptcha({ cost = 5000, maxCounter = 2500 } = {}) {
  const secrets = {
    hmacSignatureSecret: randomBytes(32).toString('hex'),
    hmacKeySignatureSecret: randomBytes(32).toString('hex'),
  }
  // The signatures of the used challenges, with the time when they expire.
  const used = new Map<string, number>()

  return {
    challenge(): Promise<Challenge> {
      return createChallenge({
        algorithm: 'PBKDF2/SHA-256',
        cost,
        // The browser tries all numbers up to this one.
        counter: randomInt(maxCounter, maxCounter / 2),
        expiresAt: new Date(Date.now() + lifetime),
        deriveKey,
        ...secrets,
      })
    },

    /** Returns the id of the solved challenge, or nothing if it is not valid (any more). */
    async check(payload: unknown): Promise<string | undefined> {
      try {
        const { challenge, solution } = JSON.parse(Buffer.from(payload as string, 'base64').toString())
        const { verified } = await verifySolution({ challenge, solution, deriveKey, ...secrets })
        if (verified && !used.has(challenge.signature)) return challenge.signature
      } catch {
        // It was not made by the captcha of the sign-up page.
      }
    },

    /** Has to be called with the id before an account is created. Works once for each id. */
    use(id: string): boolean {
      const now = Date.now()
      for (const [old, expiry] of used) if (expiry < now) used.delete(old)
      if (used.has(id)) return false
      used.set(id, now + lifetime)
      return true
    },
  }
}

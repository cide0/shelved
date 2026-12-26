import { createHash } from 'node:crypto'

const maxWrong = 10
const minute = 60_000
const period = 15 * minute
const maxEntries = 100_000

/**
 * Stops the guessing of passwords: after 10 wrong ones for the same name from the same internet
 * connection, both together are blocked for 15 minutes. Wrong friend codes are counted the same way.
 *
 * Like the used captchas, this is only kept in memory and forgotten after a restart.
 */
export function createLoginLimit() {
  // The times of the last wrong passwords. The entry with the oldest last time always comes first.
  const attempts = new Map<string, number[]>()

  // A hash needs little space, however long the name is, and nobody can read who tried what.
  const keyOf = (network: string, name: string) =>
    createHash('sha256').update(`${network} ${name}`).digest('base64url')

  return {
    /**
     * Has to be called before the password is checked. Returns 0 and counts the attempt as a wrong
     * one, so that simultaneous attempts see each other, or returns the minutes until the next try.
     */
    attempt(network: string, name: string): number {
      const now = Date.now()
      for (const [old, times] of attempts) {
        if (times.at(-1)! + period > now) break
        attempts.delete(old)
      }

      const key = keyOf(network, name)
      const times = attempts.get(key) ?? []
      // The block ends 15 minutes after the last wrong password, and not when the first one is old.
      if (times.length === maxWrong) return Math.ceil((times.at(-1)! + period - now) / minute)

      attempts.delete(key)
      if (attempts.size === maxEntries) attempts.delete(attempts.keys().next().value!)
      attempts.set(key, [...times.filter((time) => time + period > now), now])
      return 0
    },

    /** For an attempt that was not wrong. All others before it still count. */
    takeBack(network: string, name: string): void {
      attempts.get(keyOf(network, name))?.pop()
    },

    /** Has to be called when the password was right. */
    clear(network: string, name: string): void {
      attempts.delete(keyOf(network, name))
    },
  }
}

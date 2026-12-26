import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLoginLimit } from './loginLimit.ts'

const home = '203.0.113.7'
const minute = 60_000

let limit: ReturnType<typeof createLoginLimit>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  limit = createLoginLimit()
})

afterEach(() => vi.useRealTimers())

const wait = (time: number) => vi.setSystemTime(Date.now() + time)
const attempts = (count: number, name = 'mira', network = home) =>
  Array.from({ length: count }, () => limit.attempt(network, name))

describe('login limit', () => {
  it('allows 10 attempts and blocks the next ones for 15 minutes', () => {
    expect(attempts(10)).toEqual(Array(10).fill(0))
    expect(limit.attempt(home, 'mira')).toBe(15)
    wait(14 * minute + 1)
    expect(limit.attempt(home, 'mira')).toBe(1)
    wait(minute - 2)
    expect(limit.attempt(home, 'mira')).toBe(1)
    wait(1)
    expect(attempts(11)).toEqual([...Array(10).fill(0), 15])
  })

  it('blocks for 15 minutes after the last wrong password, not after the first one', () => {
    attempts(9)
    wait(14 * minute)
    attempts(1)
    wait(14 * minute)
    expect(limit.attempt(home, 'mira')).toBe(1)
  })

  it('counts only the last 15 minutes', () => {
    attempts(5)
    wait(10 * minute)
    attempts(4)
    wait(5 * minute)
    // The first 5 are too old now.
    expect(attempts(7)).toEqual([...Array(6).fill(0), 15])
  })

  it('starts again after a successful login', () => {
    attempts(10)
    limit.clear(home, 'mira')
    expect(attempts(11)).toEqual([...Array(10).fill(0), 15])
  })

  it('can take back an attempt that was not wrong, but not the others', () => {
    attempts(9)
    limit.attempt(home, 'mira')
    limit.takeBack(home, 'mira')
    expect(attempts(2)).toEqual([0, 15])
  })

  it('counts each name and each connection for itself', () => {
    attempts(11)
    expect(limit.attempt(home, 'mirabel')).toBe(0)
    expect(limit.attempt('203.0.113.8', 'mira')).toBe(0)
    expect(limit.attempt(home, 'mira')).toBe(15)
  })

  it('remembers at most 100,000 names, and forgets the oldest one first', () => {
    attempts(10, 'first')
    attempts(10, 'second')
    for (let i = 1; i <= 99_998; i++) limit.attempt(home, `name${i}`)
    expect(limit.attempt(home, 'first')).toBe(15)
    limit.attempt(home, 'one more')
    expect(limit.attempt(home, 'second')).toBe(15)
    expect(limit.attempt(home, 'first')).toBe(0)
  })
})

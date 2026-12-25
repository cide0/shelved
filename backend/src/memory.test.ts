import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemory } from './memory.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('forgets an answer after its time', () => {
  const memory = createMemory<string | null>({ minutes: 10, max: 5 })
  memory.set('a', 'answer')
  memory.set('b', null)
  vi.advanceTimersByTime(9 * 60_000)
  expect([memory.get('a'), memory.get('b'), memory.get('c')]).toEqual(['answer', null, undefined])
  vi.advanceTimersByTime(60_000)
  expect(memory.get('a')).toBeUndefined()
})

it('forgets the oldest answer when there are too many', () => {
  const memory = createMemory<number>({ minutes: 10, max: 2 })
  for (const key of ['a', 'b', 'a', 'c']) memory.set(key, 1)
  expect(['a', 'b', 'c'].filter((key) => memory.get(key))).toEqual(['a', 'c'])
})

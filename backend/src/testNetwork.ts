// Runs before each test file: no test may reach a real service. Those that need an answer from one replace fetch.
import { afterEach, expect } from 'vitest'

const realFetch = globalThis.fetch
const refused: string[] = []

globalThis.fetch = async (address, options) => {
  const { hostname, host } = new URL(address instanceof Request ? address.url : address)
  if (['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) return realFetch(address, options)
  refused.push(host)
  throw new Error(`A test wanted to reach ${host}`)
}

// The app goes on without an answer, so the error alone would not be seen.
afterEach(() => expect(refused.splice(0), 'services that this test wanted to reach').toEqual([]))

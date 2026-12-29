import { flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'

/** Stands in for the connection to the backend, which jsdom doesn't have. */
class TestEvents {
  static CLOSED = 2
  readyState = 1
  onopen = () => {}
  onmessage = (_event: { data: string }) => {}
  onerror = () => {}
  constructor(readonly path: string) {
    connections.push(this)
  }
  close = () => void (this.readyState = TestEvents.CLOSED)
}
let connections: TestEvents[] = []

export function addEvents() {
  connections = []
  vi.stubGlobal('EventSource', TestEvents)
  return {
    /** All connections until now. */
    all: () => connections,
    open: () => connections.filter(({ readyState }) => readyState !== TestEvents.CLOSED).length,
    /** The backend says that something is new. */
    async say(news: 'news' | 'loans') {
      connections.at(-1)!.onmessage({ data: news })
      await flushPromises()
    },
  }
}

import type { News } from '../../shared/friends.ts'

/**
 * Hears from the backend that something is new, for as long as the page can be seen. Without `news`, the connection was
 * just made or lost, and nobody knows what has happened in the meantime.
 */
export function useEvents(hear: (news?: News) => void) {
  let source: EventSource | undefined
  let retry: ReturnType<typeof setTimeout> | undefined

  function open() {
    clearTimeout(retry)
    if (source || typeof EventSource === 'undefined') return
    source = new EventSource('/api/events')
    source.onopen = () => hear()
    source.onmessage = ({ data }) => hear(data)
    source.onerror = () => {
      // The browser connects again by itself, but not after an answer with an error.
      if (source?.readyState !== EventSource.CLOSED) return
      source = undefined
      retry = setTimeout(open, 10_000)
      // Whoever is logged out by now finds out.
      hear()
    }
  }
  function close() {
    clearTimeout(retry)
    source?.close()
    source = undefined
  }
  return {
    /** Without a page that can be seen, phones save their battery, and browsers only allow a few connections. */
    update: () => (document.hidden ? close() : open()),
    close,
  }
}

import type { Asked, Friends, VisitedShelf } from '../../shared/friends.ts'
import { call, json } from './session.ts'

export const loadFriends = (use: (friends: Friends) => void) => call('/friends', undefined, use)

export const askFriend = (code: string, use: (asked: Asked) => void) =>
  call('/friends/requests', json('POST', { code }), use)

/** Without a shelf that the user may see, the answer has a text for `shelf`. */
export const visitShelf = (owner: string, use: (shelf: VisitedShelf) => void) =>
  call(`/shelves/${encodeURIComponent(owner)}`, undefined, use)

/** The old code stops working at once. */
export const renewCode = (use: (answer: { code: string }) => void) =>
  call('/friends/code', { method: 'POST' }, use)

export const removeFriend = (id: number) => call(`/friends/${id}`, { method: 'DELETE' })

export const answerRequest = (from: number, answer: 'accept' | 'decline') =>
  answer === 'accept'
    ? call(`/friends/requests/${from}/accept`, { method: 'POST' })
    : call(`/friends/requests/${from}`, { method: 'DELETE' })

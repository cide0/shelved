import type { ForYou, FromFriends } from '../../shared/recommendations.ts'
import { patient } from './books.ts'
import { call } from './session.ts'

export const loadForYou = (use: (found: ForYou) => void) => call('/recommendations/for-you', { signal: patient() }, use)

export const loadFromFriends = (use: (found: FromFriends) => void) => call('/recommendations/friends', undefined, use)

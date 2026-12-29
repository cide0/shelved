import type { FromFriends } from '../../shared/recommendations.ts'
import { call } from './session.ts'

export const loadFromFriends = (use: (found: FromFriends) => void) => call('/recommendations/friends', undefined, use)

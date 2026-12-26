import { createHash, randomBytes, randomInt } from 'node:crypto'

/** A secret that nobody can guess, for the cookie of a login or for a reset link. */
export const createToken = (): string => randomBytes(32).toString('base64url')

/** The database only holds this, so nobody can use what they read there. */
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

// Without 0 and O, 1, I and L, which look alike.
const codeLetters = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

/** The code with which others can ask a user to be their friend. */
export const createFriendCode = (): string =>
  Array.from({ length: 8 }, () => codeLetters[randomInt(codeLetters.length)]).join('')

import { createHash, randomBytes } from 'node:crypto'

/** A secret that nobody can guess, for the cookie of a login or for a reset link. */
export const createToken = (): string => randomBytes(32).toString('base64url')

/** The database only holds this, so nobody can use what they read there. */
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

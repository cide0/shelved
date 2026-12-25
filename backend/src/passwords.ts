import { argon2, randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

// Runs outside the event loop, so the app keeps answering meanwhile.
const derive = promisify(argon2)

// The values recommended by OWASP for Argon2id: 19 MiB of memory and about 25 ms for each password.
const memory = 19456
const passes = 2
const prefix = `$argon2id$v=19$m=${memory},t=${passes},p=1$`

const hash = (password: string, salt: Buffer) =>
  derive('argon2id', {
    // Keyboards can send a letter like "ö" as one or as two characters.
    message: password.normalize('NFC'),
    nonce: salt,
    memory,
    passes,
    parallelism: 1,
    tagLength: 32,
  })

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return `${prefix}${salt.toString('base64url')}$${(await hash(password, salt)).toString('base64url')}`
}

/** Takes the same time without a saved hash, so that nobody can measure which accounts exist. */
export async function isPassword(password: string, saved: string | undefined): Promise<boolean> {
  const [salt = '', expected = ''] = saved?.slice(prefix.length).split('$') ?? []
  const actual = await hash(password, saved ? Buffer.from(salt, 'base64url') : randomBytes(16))
  return saved !== undefined && timingSafeEqual(actual, Buffer.from(expected, 'base64url'))
}

import { describe, expect, it } from 'vitest'
import { hashPassword, isPassword } from './passwords.ts'

describe('passwords', () => {
  it('are recognized by their hash, which does not contain them', async () => {
    const hash = await hashPassword('correct horse')
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
    expect(hash).not.toContain('correct horse')
    expect(await isPassword('correct horse', hash)).toBe(true)
    expect(await isPassword('Correct horse', hash)).toBe(false)
    expect(await isPassword('', hash)).toBe(false)
  })

  it('get a different hash each time', async () => {
    expect(await hashPassword('correct horse')).not.toBe(await hashPassword('correct horse'))
  })

  it('are the same however the keyboard composes their letters', async () => {
    expect(await isPassword('scho\u0308nes Buch', await hashPassword('sch\u00f6nes Buch'))).toBe(true)
  })

  it('never match an account that does not exist', async () => {
    expect(await isPassword('correct horse', undefined)).toBe(false)
  })
})

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import pg from 'pg'
import { describe, expect, it, vi } from 'vitest'
import {
  applyMigrations,
  isDatabaseConnected,
  waitForDatabase,
  type Database,
  type Pool,
} from './database.ts'

const fakePool = (query: () => Promise<unknown>) => ({ query }) as unknown as Pool

function databaseError(code: string): Error {
  const error = new pg.DatabaseError('refused', 7, 'error')
  error.code = code
  return error
}

const quick = { retryDelay: 1, log: () => {} }

describe('isDatabaseConnected', () => {
  const fakeDatabase = (execute: () => Promise<unknown>) => ({ execute }) as unknown as Database

  it('is true when the database answers', async () => {
    expect(await isDatabaseConnected(fakeDatabase(async () => ({})))).toBe(true)
  })

  it('is false when it cannot be reached or does not answer in time', async () => {
    const refused = async () => Promise.reject(new Error('connect ECONNREFUSED'))
    expect(await isDatabaseConnected(fakeDatabase(refused))).toBe(false)
    expect(await isDatabaseConnected(fakeDatabase(() => new Promise(() => {})), 10)).toBe(false)
  })
})

describe('waitForDatabase', () => {
  it('returns at once when the database answers', async () => {
    const query = vi.fn(async () => ({}))
    await waitForDatabase(fakePool(query), quick)
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('tries again until the database can be reached and is ready', async () => {
    const query = vi
      .fn(async () => ({}))
      .mockRejectedValueOnce(new Error('connect ECONNREFUSED'))
      .mockRejectedValueOnce(databaseError('57P03')) // still starting up
    const log = vi.fn()
    await waitForDatabase(fakePool(query), { retryDelay: 1, log })
    expect(query).toHaveBeenCalledTimes(3)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('ECONNREFUSED'))
  })

  it('gives up when waiting cannot help, such as with a wrong password', async () => {
    const query = vi.fn().mockRejectedValue(databaseError('28P01'))
    await expect(waitForDatabase(fakePool(query), quick)).rejects.toThrow('refused')
    expect(query).toHaveBeenCalledTimes(1)
  })
})

describe('applyMigrations', () => {
  it('does nothing while there are no migrations', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'shelved-'))
    const query = vi.fn()
    await applyMigrations(fakePool(query), folder)
    expect(query).not.toHaveBeenCalled()
    await rm(folder, { recursive: true })
  })

  it('fails when the folder is missing', async () => {
    await expect(applyMigrations(fakePool(vi.fn()), '/does/not/exist')).rejects.toThrow()
  })
})

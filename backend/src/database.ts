import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { DrizzleQueryError, sql } from 'drizzle-orm'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'
import * as schema from './schema.ts'

export type Pool = pg.Pool
export type Database = NodePgDatabase<typeof schema>

export function createPool(connectionString: string): Pool {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 })
  // Without this, a lost connection that is not in use would end the process.
  pool.on('error', (error) => console.error(`Lost a database connection: ${error.message}`))
  return pool
}

export const createDatabase = (pool: Pool): Database => drizzle(pool, { schema })

export async function isDatabaseConnected(db: Database, timeout = 2000): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  const tooLate = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), timeout)
  })
  const answer = db.execute(sql`select 1`).then(
    () => true,
    () => false,
  )
  const connected = await Promise.race([answer, tooLate])
  clearTimeout(timer)
  return connected
}

// PostgreSQL answered, but with something other than "starting up" (57P03) or
// "too many connections" (class 53), so trying again would not change anything.
const isPermanent = (error: unknown): boolean =>
  error instanceof pg.DatabaseError && error.code !== '57P03' && !error.code?.startsWith('53')

/** Whether a query failed because the database is not there, and not because of the query. */
export const isUnreachable = (error: unknown): boolean =>
  error instanceof DrizzleQueryError && !isPermanent(error.cause)

/** For the log: Drizzle's own error contains all values of the query, such as password hashes. */
export const withoutValues = (error: unknown): unknown =>
  error instanceof DrizzleQueryError ? error.cause : error

export async function waitForDatabase(
  pool: Pool,
  { retryDelay = 1000, log = console.log as (message: string) => void } = {},
): Promise<void> {
  while (true) {
    try {
      await pool.query('select 1')
      return
    } catch (error) {
      if (isPermanent(error)) throw error
      const { message, code } = error as Error & { code?: string }
      log(`Waiting for the database: ${message || code}`)
      await sleep(retryDelay)
    }
  }
}

export async function applyMigrations(pool: Pool, folder: string): Promise<void> {
  await access(folder)
  // Drizzle creates its journal together with the first migration.
  const hasMigrations = await access(join(folder, 'meta/_journal.json')).then(
    () => true,
    () => false,
  )
  if (hasMigrations) await migrate(createDatabase(pool), { migrationsFolder: folder })
}

// Used only by the tests: a real PostgreSQL that runs inside the test process, with the real tables.
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import type { Database } from './database.ts'
import * as schema from './schema.ts'

export async function createTestDatabase(): Promise<Database> {
  const db = drizzle(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)) })
  return db as unknown as Database
}

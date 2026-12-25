import type { Server } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.ts'
import { applyMigrations, createPool, waitForDatabase } from './database.ts'

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL is not set')

const pool = createPool(connectionString)
let server: Server | undefined

function shutDown(): void {
  if (!server) process.exit()
  server.close(async () => {
    await pool.end()
    process.exit()
  })
  // Requests that are still running get a few seconds to finish.
  setTimeout(() => process.exit(), 5000).unref()
}
process.on('SIGTERM', shutDown)
process.on('SIGINT', shutDown)

try {
  await waitForDatabase(pool)
  await applyMigrations(pool, path('../migrations'))
} catch (error) {
  console.error('The database could not be prepared, so the app does not start.', error)
  process.exit(1)
}

const app = createApp({
  pool,
  frontendDir: process.env.NODE_ENV === 'production' ? path('../../frontend/dist') : undefined,
})
const port = Number(process.env.PORT ?? 3000)
server = app.listen(port, (error) => {
  if (error) throw error
  console.log(`The backend is listening on port ${port}`)
})

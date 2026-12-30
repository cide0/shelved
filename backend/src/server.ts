import type { Server } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createAdmin, deleteOldSignUps } from './accounts.ts'
import { createApp } from './app.ts'
import { measureCovers } from './coverSizes.ts'
import {
  applyMigrations,
  createDatabase,
  createPool,
  waitForDatabase,
  withoutValues,
} from './database.ts'
import { endAllStreams } from './events.ts'
import { settleRounds } from './quoteOffs.ts'
import { deleteExpiredResetLinks } from './resetLinks.ts'
import { deleteExpiredSessions } from './sessions.ts'

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL is not set')

const pool = createPool(connectionString)
const db = createDatabase(pool)
let server: Server | undefined

function shutDown(): void {
  if (!server) process.exit()
  server.close(async () => {
    await pool.end()
    process.exit()
  })
  endAllStreams()
  // Requests that are still running get a few seconds to finish.
  setTimeout(() => process.exit(), 5000).unref()
}
process.on('SIGTERM', shutDown)
process.on('SIGINT', shutDown)

try {
  await waitForDatabase(pool)
  await applyMigrations(pool, path('../migrations'))
  await createAdmin(db, {
    username: process.env.ADMIN_USERNAME,
    password: process.env.ADMIN_PASSWORD,
  })
} catch (error) {
  console.error('The database could not be prepared, so the app does not start.', withoutValues(error))
  process.exit(1)
}

async function cleanUp(): Promise<void> {
  try {
    await deleteExpiredSessions(db)
    await deleteExpiredResetLinks(db)
    await deleteOldSignUps(db)
  } catch (error) {
    console.error('Old sessions, reset links and addresses could not be deleted.', withoutValues(error))
  }
  try {
    await settleRounds(db)
  } catch (error) {
    console.error('Old quote offs could not be finished.', withoutValues(error))
  }
}
await cleanUp()
setInterval(cleanUp, 10 * 60_000).unref()

const app = createApp({
  db,
  // Railway sets this variable itself, in every deployment.
  onRailway: process.env.RAILWAY_ENVIRONMENT_NAME !== undefined,
  frontendDir: process.env.NODE_ENV === 'production' ? path('../../frontend/dist') : undefined,
})
const port = Number(process.env.PORT ?? 3000)
server = app.listen(port, (error) => {
  if (error) throw error
  console.log(`The backend is listening on port ${port}`)
})

// Nobody waits for this, as it loads pictures from other services.
measureCovers(db).catch((error) => console.error('The covers could not be measured.', withoutValues(error)))

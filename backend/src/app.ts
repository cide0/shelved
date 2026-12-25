import { join } from 'node:path'
import express, { type Express } from 'express'
import type { Status } from '../../shared/status.ts'
import { isDatabaseConnected, type Pool } from './database.ts'

interface Options {
  pool: Pool
  // Folder of the built frontend. Not set in local development, where Vite serves it.
  frontendDir?: string
}

export function createApp({ pool, frontendDir }: Options): Express {
  const app = express()
  app.disable('x-powered-by')

  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
  })

  app.get('/api/status', async (_request, response) => {
    const status: Status = {
      database: (await isDatabaseConnected(pool)) ? 'connected' : 'disconnected',
    }
    response.json(status)
  })

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found' })
  })

  if (frontendDir) serveFrontend(app, frontendDir)
  return app
}

function serveFrontend(app: Express, frontendDir: string): void {
  // The names of these files change with their content, so browsers can keep them.
  app.use(
    '/assets',
    express.static(join(frontendDir, 'assets'), { immutable: true, maxAge: '1y' }),
    (_request, response) => {
      response.sendStatus(404)
    },
  )
  app.use(express.static(frontendDir, { index: false, cacheControl: false }))
  // Every other address is a page of the single-page app.
  app.get('/{*path}', (_request, response) => {
    response.set('Cache-Control', 'no-cache')
    response.sendFile('index.html', { root: frontendDir, cacheControl: false })
  })
}

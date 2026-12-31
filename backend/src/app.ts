import { join } from 'node:path'
import express, { type ErrorRequestHandler, type Express } from 'express'
import { accountRoutes, refuseOtherSites, requireLogin } from './accountRoutes.ts'
import { adminRoutes } from './adminRoutes.ts'
import { bookmarkRoutes } from './bookmarkRoutes.ts'
import { bookRoutes } from './bookRoutes.ts'
import { borrowRoutes } from './borrowRoutes.ts'
import { createCaptcha, type Captcha } from './captcha.ts'
import { isUnreachable, withoutValues, type Database } from './database.ts'
import { entryRoutes } from './entryRoutes.ts'
import { openStream } from './events.ts'
import { furnishingRoutes } from './furnishingRoutes.ts'
import { friendRoutes, notificationRoutes } from './friendRoutes.ts'
import { quoteOffRoutes } from './quoteOffRoutes.ts'
import { recommendationRoutes } from './recommendationRoutes.ts'
import { shelfRoutes } from './shelfRoutes.ts'
import { taskRoutes } from './taskRoutes.ts'
import { unboxingRoutes } from './unboxingRoutes.ts'
import { wheelRoutes } from './wheelRoutes.ts'
import { wishRoutes } from './wishRoutes.ts'

interface Options {
  db: Database
  // Folder of the built frontend. Not set in local development, where Vite serves it.
  frontendDir?: string
  // Behind Railway's proxy: every page is served over https, and X-Real-IP can be trusted.
  onRailway?: boolean
  captcha?: Captcha
}

export function createApp({
  db,
  frontendDir,
  onRailway = false,
  captcha = createCaptcha(),
}: Options): Express {
  const app = express()
  app.disable('x-powered-by')
  app.use((_request, response, next) => {
    // No other website can show the app in a frame, and no browser guesses what kind of file something is.
    response.set({ 'Content-Security-Policy': "frame-ancestors 'self'", 'X-Content-Type-Options': 'nosniff' })
    next()
  })

  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
  })
  // Everything below needs a login, apart from the calls listed next to requireLogin. It is only checked when all of
  // the call has arrived, as the login may have ended in the meantime.
  app.use('/api', express.json(), requireLogin(db, onRailway), refuseOtherSites)

  app.use('/api', accountRoutes({ db, captcha, onRailway }))
  app.use('/api/books', bookRoutes(db))
  app.use('/api/books/:book', entryRoutes(db))
  app.use('/api/covers', unboxingRoutes(db))
  app.use('/api/wishlist', wishRoutes(db))
  app.use('/api/recommendations', recommendationRoutes(db))
  app.use('/api/wheel', wheelRoutes(db))
  app.use('/api/tasks', taskRoutes(db))
  app.use('/api/bookmarks', bookmarkRoutes(db))
  app.use('/api/quote-offs', quoteOffRoutes(db))
  app.use('/api/shelf', furnishingRoutes(db))
  app.use('/api/shelves', shelfRoutes(db))
  app.use('/api/borrowing', borrowRoutes(db))
  app.use('/api/friends', friendRoutes(db))
  app.use('/api/notifications', notificationRoutes(db))
  app.use('/api/admin', adminRoutes(db))
  app.get('/api/events', (_request, response) => openStream(response.locals.user!.id, response))

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found' })
  })
  app.use('/api', answerError)

  if (frontendDir) serveFrontend(app, frontendDir)
  return app
}

// Four parameters tell Express that this handles errors.
const answerError: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error.status >= 400 && error.status < 500) {
    response.status(error.status).json({ error: 'This request is not valid.' })
    return
  }
  if (isUnreachable(error)) {
    console.error('The database cannot be reached.')
    response.status(503).json({ error: 'The database cannot be reached.' })
    return
  }
  console.error(withoutValues(error))
  response.status(500).json({ error: 'Something went wrong.' })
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

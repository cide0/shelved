import { DrizzleQueryError } from 'drizzle-orm'
import { Router, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { genres, type Genre } from '../../shared/recommendations.ts'
import type { Database } from './database.ts'
import { findForYou, findFromFriends, findOfGenre } from './recommendations.ts'

/** What needs Hardcover says so when it does not answer. The reason is in the log. */
async function answer(response: Response, find: () => Promise<object>): Promise<void> {
  try {
    response.json(await find())
  } catch (error) {
    // Its message has the values of the query, and it has nothing to do with Hardcover.
    if (error instanceof DrizzleQueryError) throw error
    console.error(`Books could not be recommended: ${(error as Error).message}`)
    const form = 'Hardcover, where these books come from, can’t be reached right now. Try again in a moment.'
    response.status(503).json({ errors: { form } satisfies FormErrors })
  }
}

/** Everything below /api/recommendations. */
export function recommendationRoutes(db: Database): Router {
  const router = Router()

  router.get('/for-you', (_request, response) => {
    const { id, bookLanguage } = response.locals.user!
    return answer(response, () => findForYou(db, id, bookLanguage))
  })

  router.get('/friends', async (_request, response) => {
    response.json(await findFromFriends(db, response.locals.user!.id))
  })

  router.get('/genres/:genre', (request, response, next) => {
    const { genre } = request.params
    if (!Object.hasOwn(genres, genre)) return next()
    const { id, bookLanguage } = response.locals.user!
    return answer(response, async () => ({ books: await findOfGenre(db, id, genre as Genre, bookLanguage) }))
  })

  return router
}

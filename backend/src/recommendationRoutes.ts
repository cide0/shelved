import { DrizzleQueryError } from 'drizzle-orm'
import { Router, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { genres, moods, type Genre, type Mood } from '../../shared/recommendations.ts'
import { readDetails } from './bookRoutes.ts'
import type { Database } from './database.ts'
import { logFailure } from './outside.ts'
import { findForYou, findFromFriends, findOfGenre, findOfMood } from './recommendations.ts'
import { findDetails } from './suggestionDetails.ts'

/** What needs Hardcover says so when it does not answer. The reason is in the log. */
async function answer(response: Response, find: () => Promise<object>): Promise<void> {
  try {
    response.json(await find())
  } catch (error) {
    // Its message has the values of the query, and it has nothing to do with Hardcover.
    if (error instanceof DrizzleQueryError) throw error
    logFailure('Books could not be recommended', error)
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

  // The browser asks for it when a book is opened.
  router.get('/details', async (request, response) => {
    const { title, author, isbn, googleId } = request.query
    const { errors, details } = readDetails({ title, author, isbn, googleId: googleId || null })
    if (!details) return void response.status(400).json({ errors })
    response.json(await findDetails(details))
  })

  router.get('/genres/:genre', (request, response, next) => {
    const { genre } = request.params
    if (!Object.hasOwn(genres, genre)) return next()
    const { id, bookLanguage } = response.locals.user!
    return answer(response, async () => ({ books: await findOfGenre(db, id, genre as Genre, bookLanguage) }))
  })

  router.get('/moods/:mood', (request, response, next) => {
    const { mood } = request.params
    if (!Object.hasOwn(moods, mood)) return next()
    const { id, bookLanguage } = response.locals.user!
    return answer(response, async () => ({ books: await findOfMood(db, id, mood as Mood, bookLanguage) }))
  })

  return router
}

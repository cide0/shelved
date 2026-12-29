import { Router } from 'express'
import type { Database } from './database.ts'
import { findFromFriends } from './recommendations.ts'

/** Everything below /api/recommendations. */
export function recommendationRoutes(db: Database): Router {
  const router = Router()

  router.get('/friends', async (_request, response) => {
    response.json(await findFromFriends(db, response.locals.user!.id))
  })

  return router
}

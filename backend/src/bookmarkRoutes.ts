import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { isBookmark } from '../../shared/bookmarks.ts'
import { findBookmarks, setStandard } from './bookmarks.ts'
import type { Database } from './database.ts'

export const noBookmark: { errors: FormErrors } = { errors: { form: 'You don’t have this bookmark.' } }

/** Everything below /api/bookmarks. */
export function bookmarkRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (_request, response) => {
    response.json(await findBookmarks(db, response.locals.user!.id))
  })

  router.put('/standard', async (request, response) => {
    const bookmark: unknown = request.body?.bookmark
    const own = isBookmark(bookmark) && (await setStandard(db, response.locals.user!.id, bookmark))
    if (own) return void response.json(own)
    response.status(400).json(noBookmark)
  })

  return router
}

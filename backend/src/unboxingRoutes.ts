import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { tooFewCoins } from '../../shared/shop.ts'
import type { Database } from './database.ts'
import { buyCover, listCovers } from './unboxing.ts'

/** Everything below /api/covers, the collection of the user. bookRoutes.ts puts the covers on the books. */
export function unboxingRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (_request, response) => {
    response.json(await listCovers(db, response.locals.user!.id))
  })

  // Whatever the browser sends, it has no say in the pattern.
  router.post('/', async (_request, response) => {
    const bought = await buyCover(db, response.locals.user!.id)
    if (typeof bought !== 'string') return void response.status(201).json(bought)
    const form = bought === 'too few coins' ? tooFewCoins : 'You have already unboxed all covers.'
    response.status(409).json({ errors: { form } satisfies FormErrors })
  })

  return router
}

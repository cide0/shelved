import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { readDesign } from '../../shared/designs.ts'
import { tooFewCoins } from '../../shared/shop.ts'
import { notValid } from './bookRoutes.ts'
import type { Database } from './database.ts'
import { buyCover, listCovers, makeCover } from './unboxing.ts'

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

  // A cover that the user has made. What is saved is only what the check has read, and never what the browser sent.
  router.post('/designs', async (request, response) => {
    const design = readDesign(request.body?.design)
    if (!design) return void response.status(400).json({ errors: { form: notValid } satisfies FormErrors })
    const made = await makeCover(db, response.locals.user!.id, design)
    if (typeof made !== 'string') return void response.status(201).json(made)
    response.status(409).json({ errors: { form: tooFewCoins } satisfies FormErrors })
  })

  return router
}

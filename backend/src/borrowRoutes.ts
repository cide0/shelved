import { Router, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { shelfFull } from '../../shared/books.ts'
import { notThere, readId } from './bookRoutes.ts'
import { answerRequest, requestBook, takeBackRequest } from './borrowing.ts'
import type { Database } from './database.ts'

/** Everything below /api/borrowing. */
export function borrowRoutes(db: Database): Router {
  const router = Router()

  router.param('id', (_request, response, next, id) => {
    if (readId(id)) return next()
    response.status(404).json(notThere)
  })

  // Two requests instead of one that switches, so that each of them can arrive twice.
  router.put('/books/:id', async (request, response) => {
    const result = await requestBook(db, response.locals.user!.id, Number(request.params.id))
    if (result === 'requested') return void response.sendStatus(204)
    if (result === 'gone') return void response.status(404).json(notThere)
    const form = result === 'full' ? shelfFull : 'This book can’t be borrowed right now.'
    response.status(409).json({ errors: { form } satisfies FormErrors })
  })

  router.delete('/books/:id', async (request, response) => {
    if (await takeBackRequest(db, response.locals.user!.id, Number(request.params.id))) {
      return void response.sendStatus(204)
    }
    response.status(409).json({ errors: { form: 'You have already received this book.' } satisfies FormErrors })
  })

  /** Only the owner of the book can answer. For everybody else, there is no such request. */
  async function answer(id: string, isLent: boolean, response: Response) {
    if (await answerRequest(db, response.locals.user!.id, Number(id), isLent)) return void response.sendStatus(204)
    const request = 'This request no longer exists.'
    response.status(404).json({ errors: { request } satisfies FormErrors })
  }

  router.post('/requests/:id/accept', (request, response) => answer(request.params.id, true, response))
  router.delete('/requests/:id', (request, response) => answer(request.params.id, false, response))

  return router
}

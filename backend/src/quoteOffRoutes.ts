import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { quotesPerRound } from '../../shared/quoteOffs.ts'
import { isId, readId } from './bookRoutes.ts'
import type { Database } from './database.ts'
import { zoneOrUtc } from './days.ts'
import { acceptInvitation, answer, askNext, challenge, declineInvitation, findRound, listLeaders, listRivals, seeResult } from './quoteOffs.ts'

const notValid: { errors: FormErrors } = { errors: { form: 'This request is not valid.' } }
const gone: { errors: FormErrors } = { errors: { form: 'This round is no longer there.' } }
const noInvitation: { errors: FormErrors } = { errors: { request: 'This invitation no longer exists.' } }

/** Everything below /api/quote-offs. The right book of a quote is only sent after it was answered. */
export function quoteOffRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (request, response) => {
    response.json(await listRivals(db, response.locals.user!.id, zoneOrUtc(request.query.zone)))
  })

  router.get('/leaderboard', async (_request, response) => {
    response.json(await listLeaders(db, response.locals.user!.id))
  })

  router.post('/', async (request, response) => {
    const { friend, zone }: { friend?: unknown; zone?: unknown } = request.body ?? {}
    if (!isId(friend)) return void response.status(400).json(notValid)
    const round = await challenge(db, response.locals.user!.id, friend, zoneOrUtc(zone))
    if (typeof round !== 'string') return void response.json(round)
    response.status(409).json({ errors: { form: round } satisfies FormErrors })
  })

  router.param('id', (_request, response, next, id) => {
    if (readId(id)) return next()
    response.status(404).json(gone)
  })

  router.get('/:id', async (request, response) => {
    const round = await findRound(db, response.locals.user!.id, Number(request.params.id))
    response.status(round ? 200 : 404).json(round ?? gone)
  })

  router.post('/:id/next', async (request, response) => {
    const progress = await askNext(db, response.locals.user!.id, Number(request.params.id))
    response.status(progress ? 200 : 404).json(progress ?? gone)
  })

  router.post('/:id/answer', async (request, response) => {
    const { quote, book }: { quote?: unknown; book?: unknown } = request.body ?? {}
    const isPlace = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0
    if (!isPlace(quote) || quote >= quotesPerRound || !(book === null || isPlace(book))) {
      return void response.status(400).json(notValid)
    }
    const progress = await answer(db, response.locals.user!.id, Number(request.params.id), quote, book)
    response.status(progress ? 200 : 404).json(progress ?? gone)
  })

  // Only the browser knows when the result is really on the screen, as it is loaded earlier.
  router.post('/:id/seen', async (request, response) => {
    if (await seeResult(db, response.locals.user!.id, Number(request.params.id))) return void response.sendStatus(204)
    response.status(404).json(gone)
  })

  router.post('/:id/accept', async (request, response) => {
    const round = await acceptInvitation(db, response.locals.user!.id, Number(request.params.id))
    response.status(round ? 200 : 404).json(round ?? noInvitation)
  })

  router.delete('/:id/invitation', async (request, response) => {
    if (await declineInvitation(db, response.locals.user!.id, Number(request.params.id))) return void response.sendStatus(204)
    response.status(404).json(noInvitation)
  })

  return router
}

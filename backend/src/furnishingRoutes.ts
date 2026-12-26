import { Router, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { soldTypes, type ShelfType, type SoldType } from '../../shared/shelf.ts'
import { tooFewCoins } from '../../shared/shop.ts'
import type { Database } from './database.ts'
import { buySection, buyType, changeColor, changeType, findOwnShelf } from './furnishing.ts'

// The app never sends this.
const notValid = 'This request is not valid.'
const notOwned = 'You don’t have this shelf yet.'

const isSold = (type: unknown): type is SoldType => soldTypes.includes(type as SoldType)
const isType = (type: unknown): type is ShelfType => type === 'oak' || isSold(type)
const isColor = (color: unknown): color is string => typeof color === 'string' && /^#[\dA-F]{6}$/i.test(color)

/** Everything below /api/shelf, the look of the user's own one. shelfRoutes.ts has those of friends. */
export function furnishingRoutes(db: Database): Router {
  const router = Router()

  /** Without an answer, it says why not. */
  function send(response: Response, answer: object | undefined, problem: string) {
    if (answer) return void response.json(answer)
    response.status(409).json({ errors: { form: problem } satisfies FormErrors })
  }
  const refuse = (response: Response) => void response.status(400).json({ errors: { form: notValid } satisfies FormErrors })

  router.get('/', async (_request, response) => {
    response.json(await findOwnShelf(db, response.locals.user!.id))
  })

  router.post('/sections', async (_request, response) => {
    send(response, await buySection(db, response.locals.user!.id), tooFewCoins)
  })

  router.post('/types', async (request, response) => {
    const type: unknown = request.body?.type
    if (!isSold(type)) return refuse(response)
    send(response, await buyType(db, response.locals.user!.id, type), tooFewCoins)
  })

  router.put('/type', async (request, response) => {
    const type: unknown = request.body?.type
    if (!isType(type)) return refuse(response)
    send(response, await changeType(db, response.locals.user!.id, type), notOwned)
  })

  router.put('/color', async (request, response) => {
    const color: unknown = request.body?.color
    if (!isColor(color)) return refuse(response)
    send(response, await changeColor(db, response.locals.user!.id, color.toUpperCase()), notOwned)
  })

  return router
}

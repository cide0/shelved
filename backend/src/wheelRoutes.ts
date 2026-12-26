import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { tooFewCoins } from '../../shared/shop.ts'
import type { Database } from './database.ts'
import { buySpin, findSpins, isTimeZone, spin } from './wheel.ts'

const unknownZone: { errors: FormErrors } = { errors: { form: 'The time zone of your device is not known.' } }
const noSpins: { errors: FormErrors } = { errors: { form: 'You have no spins left.' } }

/** Everything below /api/wheel. The browser sends its time zone, as the free spin comes back at midnight there. */
export function wheelRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (request, response) => {
    const { zone } = request.query
    if (!isTimeZone(zone)) return void response.status(400).json(unknownZone)
    response.json(await findSpins(db, response.locals.user!.id, zone))
  })

  router.post('/spin', async (request, response) => {
    const zone: unknown = request.body?.zone
    if (!isTimeZone(zone)) return void response.status(400).json(unknownZone)
    const result = await spin(db, response.locals.user!.id, zone)
    if (result) return void response.json(result)
    response.status(409).json(noSpins)
  })

  router.post('/spins', async (request, response) => {
    const zone: unknown = request.body?.zone
    if (!isTimeZone(zone)) return void response.status(400).json(unknownZone)
    const bought = await buySpin(db, response.locals.user!.id, zone)
    if (bought) return void response.json(bought)
    response.status(409).json({ errors: { form: tooFewCoins } satisfies FormErrors })
  })

  return router
}

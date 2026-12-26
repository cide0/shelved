import { Router, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import type { Friends } from '../../shared/friends.ts'
import { isId, readId } from './bookRoutes.ts'
import type { Database } from './database.ts'
import {
  acceptRequest,
  askFriend,
  cleanCode,
  declineRequest,
  findByCode,
  findCode,
  listFriends,
  removeFriend,
  renewCode,
  unknownCode,
} from './friends.ts'
import { createLoginLimit } from './loginLimit.ts'
import { countNew, listNotifications, markSeen } from './notifications.ts'

/** Everything below /api/friends. The ids in the addresses are those of the other users. */
export function friendRoutes(db: Database): Router {
  const router = Router()
  // Codes can't be guessed: 10 wrong ones are allowed in 15 minutes, as for passwords. They count for
  // the account, whatever internet connection it uses.
  const limit = createLoginLimit()
  const refuse = (response: Response, errors: FormErrors, status = 400) =>
    void response.status(status).json({ errors })

  router.get('/', async (_request, response) => {
    const { id } = response.locals.user!
    const [code, friends] = await Promise.all([findCode(db, id), listFriends(db, id)])
    response.json({ code, friends } satisfies Friends)
  })

  router.post('/code', async (_request, response) => {
    response.json({ code: await renewCode(db, response.locals.user!.id) })
  })

  router.post('/requests', async (request, response) => {
    const { id } = response.locals.user!
    const code = cleanCode(request.body?.code)
    if (!code) return refuse(response, { code: 'Enter a friend code.' })

    const minutes = limit.attempt('friend code', `${id}`)
    if (minutes > 0) {
      const time = minutes === 1 ? '1 minute' : `${minutes} minutes`
      return refuse(response, { code: `Too many wrong codes. Try again in ${time}.` }, 429)
    }
    const other = await findByCode(db, code)
    if (!other) return refuse(response, { code: unknownCode }, 404)
    // The wrong ones before it still count. Otherwise a code one knows would allow new guesses.
    limit.takeBack('friend code', `${id}`)

    const asked = await askFriend(db, id, other)
    if (typeof asked === 'string') return refuse(response, { code: asked }, 409)
    response.json(asked)
  })

  router.param('id', (_request, _response, next, id) => next(readId(id) ? undefined : 'route'))

  router.post('/requests/:id/accept', async (request, response) => {
    const areFriends = await acceptRequest(db, response.locals.user!.id, Number(request.params.id))
    if (areFriends) return void response.sendStatus(204)
    refuse(response, { request: 'This request no longer exists.' }, 404)
  })

  // A request or a friend that is already gone is fine too.
  router.delete('/requests/:id', async (request, response) => {
    await declineRequest(db, response.locals.user!.id, Number(request.params.id))
    response.sendStatus(204)
  })

  router.delete('/:id', async (request, response) => {
    await removeFriend(db, response.locals.user!.id, Number(request.params.id))
    response.sendStatus(204)
  })

  return router
}

/** Everything below /api/notifications. */
export function notificationRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (_request, response) => {
    response.json(await listNotifications(db, response.locals.user!.id))
  })

  router.get('/count', async (_request, response) => {
    response.json({ count: await countNew(db, response.locals.user!.id) })
  })

  router.post('/seen', async (request, response) => {
    const { id } = response.locals.user!
    const ids: unknown = request.body?.ids
    if (!Array.isArray(ids) || !ids.every(isId)) {
      return void response.status(400).json({ errors: { form: 'This request is not valid.' } })
    }
    await markSeen(db, id, ids)
    response.json({ count: await countNew(db, id) })
  })

  return router
}

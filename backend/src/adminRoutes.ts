import { Router, type RequestHandler } from 'express'
import { listUsers } from './accounts.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { createResetLink } from './resetLinks.ts'

const requireAdmin: RequestHandler = (_request, response, next) => {
  if (response.locals.user?.isAdmin) return next()
  response.status(403).json({ error: 'Only the admin can do this.' })
}

/** Everything below /api/admin. All calls in here are only for the admin, also those added later. */
export function adminRoutes(db: Database): Router {
  const router = Router()
  router.use(requireAdmin)

  router.param('id', (_request, _response, next, id) => {
    next(/^\d{1,9}$/.test(id) ? undefined : 'route')
  })

  router.get('/users', async (_request, response) => {
    response.json(await listUsers(db))
  })

  router.delete('/users/:id', async (request, response) => {
    const id = Number(request.params.id)
    if (id === response.locals.user!.id) {
      return void response.status(403).json({ error: 'The admin account cannot be deleted.' })
    }
    // Somebody who is already gone is fine too.
    await deleteUser(db, id)
    response.sendStatus(204)
  })

  router.post('/users/:id/reset-link', async (request, response) => {
    const link = await createResetLink(db, Number(request.params.id))
    if (link) return void response.json(link)
    response.status(404).json({ errors: { form: 'This account no longer exists.' } })
  })

  return router
}

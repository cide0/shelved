import { and, eq } from 'drizzle-orm'
import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import type { VisitedShelf } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import { readId } from './bookRoutes.ts'
import { listBooks } from './books.ts'
import type { Database } from './database.ts'
import { mayVisit } from './friends.ts'
import { users } from './schema.ts'

/** Everything below /api/shelves. The number in the address is the id of the owner. */
export function shelfRoutes(db: Database): Router {
  const router = Router()

  router.get('/:id', async (request, response) => {
    const id = readId(request.params.id)
    const visitor = response.locals.user!.id
    const [owner] = id
      ? await db.select(personFields).from(users).where(and(eq(users.id, id), mayVisit(db, visitor, users.id)))
      : []
    if (owner) return void response.json({ owner, books: await listBooks(db, owner.id) } satisfies VisitedShelf)
    // The same whether the user exists or not.
    const shelf = 'You can only visit the shelves of your friends.'
    response.status(404).json({ errors: { shelf } satisfies FormErrors })
  })

  return router
}

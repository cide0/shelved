import { and, eq } from 'drizzle-orm'
import { Router, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import type { Person, VisitedShelf } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import { readId } from './bookRoutes.ts'
import { listBorrowing } from './borrowing.ts'
import { listBooks } from './books.ts'
import type { Database } from './database.ts'
import { mayVisit } from './friends.ts'
import { findLook } from './furnishing.ts'
import { users } from './schema.ts'
import { listTopBooks } from './topBooks.ts'
import { listWishes } from './wishes.ts'

/** Everything below /api/shelves. The number in the address is the id of the owner. */
export function shelfRoutes(db: Database): Router {
  const router = Router()

  /** The owner, if the user may visit them. */
  async function findOwner(idText: string, response: Response): Promise<Person | undefined> {
    const id = readId(idText)
    const isOwner = id && and(eq(users.id, id), mayVisit(db, response.locals.user!.id, users.id))
    const [owner] = isOwner ? await db.select(personFields).from(users).where(isOwner) : []
    if (owner) return owner
    // The same whether the user exists or not.
    const shelf = 'You can only visit the shelves of your friends.'
    response.status(404).json({ errors: { shelf } satisfies FormErrors })
  }

  router.get('/:id', async (request, response) => {
    const owner = await findOwner(request.params.id, response)
    if (!owner) return
    const [books, shelf, topBooks, borrowing] = await Promise.all([
      listBooks(db, owner.id, response.locals.user!.id),
      findLook(db, owner.id),
      listTopBooks(db, owner.id),
      listBorrowing(db, owner.id, response.locals.user!.id),
    ])
    response.json({ owner, books, shelf, topBooks, borrowing } satisfies VisitedShelf)
  })

  router.get('/:id/wishlist', async (request, response) => {
    const owner = await findOwner(request.params.id, response)
    if (owner) response.json(await listWishes(db, owner.id))
  })

  return router
}

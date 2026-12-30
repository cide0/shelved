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
import { listWishes, reserveGift, takeBackGift } from './wishes.ts'

/** Everything below /api/shelves. The number in the address is the id of the owner. */
export function shelfRoutes(db: Database): Router {
  const router = Router()

  /** The owner, if the user may visit them. */
  async function findOwner(idText: string, response: Response): Promise<Person | undefined> {
    const id = readId(idText)
    const isOwner = id && and(eq(users.id, id), mayVisit(db, response.locals.user!.id, users.id))
    const [owner] = isOwner ? await db.select(personFields).from(users).where(isOwner) : []
    if (owner) return owner
    refuse(response)
  }

  /** The same whether the user exists or not. */
  function refuse(response: Response) {
    const shelf = 'You can only visit the shelves of your friends.'
    response.status(404).json({ errors: { shelf } satisfies FormErrors })
  }

  /** Like findOwner, but for something that only friends can do. */
  async function findFriend(idText: string, response: Response): Promise<Person | undefined> {
    const owner = await findOwner(idText, response)
    if (owner?.id !== response.locals.user!.id) return owner
    refuse(response)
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
    if (owner) response.json(await listWishes(db, owner.id, response.locals.user!.id))
  })

  // The owner is refused like a stranger, whether there is a gift or not.
  router.put('/:id/wishlist/:wish/gift', async (request, response) => {
    const owner = await findFriend(request.params.id, response)
    if (!owner) return
    const wish = readId(request.params.wish)
    const result = wish ? await reserveGift(db, response.locals.user!.id, owner.id, wish) : 'gone'
    if (result === 'reserved') return void response.sendStatus(204)
    if (result === 'strangers') return refuse(response)
    const [status, form] =
      result === 'taken'
        ? [409, 'Somebody else is already getting this book.']
        : [404, 'This book is no longer on the wishlist.']
    response.status(status).json({ errors: { form } satisfies FormErrors })
  })

  router.delete('/:id/wishlist/:wish/gift', async (request, response) => {
    const owner = await findFriend(request.params.id, response)
    if (!owner) return
    const wish = readId(request.params.wish)
    if (wish) await takeBackGift(db, response.locals.user!.id, owner.id, wish)
    response.sendStatus(204)
  })

  return router
}

import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { shelfFull } from '../../shared/books.ts'
import { wishlistFull, type LinksForm } from '../../shared/wishes.ts'
import { readDetails, readId, textOf, type Unknown } from './bookRoutes.ts'
import { findCover } from './covers.ts'
import type { Database } from './database.ts'
import { automaticLinks, readLink } from './shops.ts'
import { addWish, deleteWish, findWish, listOwnWishes, saveLinks, shelveWish } from './wishes.ts'

const notFound: { errors: FormErrors } = { errors: { form: 'This book is no longer on your wishlist.' } }

/** Everything below /api/wishlist, which is always the user's own one. shelfRoutes.ts has those of friends. */
export function wishRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (_request, response) => {
    response.json(await listOwnWishes(db, response.locals.user!.id))
  })

  router.post('/', async (request, response) => {
    const { errors, details } = readDetails(request.body ?? {})
    if (!details) return void response.status(400).json({ errors })
    const cover = await findCover(details.isbn, details.googleId)
    const added = await addWish(db, response.locals.user!.id, details, cover)
    if (added) return void response.status(201).json(added)
    response.status(409).json({ errors: { form: wishlistFull } satisfies FormErrors })
  })

  router.put('/:id/links', async (request, response) => {
    const owner = response.locals.user!.id
    const id = readId(request.params.id)
    const wish = id && (await findWish(db, owner, id))
    if (!wish) return void response.status(404).json(notFound)
    const form: Unknown<LinksForm> = request.body ?? {}
    const automatic = automaticLinks(wish)
    const amazon = readLink(textOf(form.amazon), automatic.amazon)
    const thalia = readLink(textOf(form.thalia), automatic.thalia)
    if ('error' in amazon || 'error' in thalia) {
      const errors: FormErrors = {
        amazon: 'error' in amazon ? amazon.error : undefined,
        thalia: 'error' in thalia ? thalia.error : undefined,
      }
      return void response.status(400).json({ errors })
    }
    const saved = await saveLinks(db, owner, id, { amazonLink: amazon.link, thaliaLink: thalia.link })
    if (saved) return void response.json(saved)
    response.status(404).json(notFound)
  })

  router.post('/:id/shelf', async (request, response) => {
    const id = readId(request.params.id)
    const book = id ? await shelveWish(db, response.locals.user!.id, id) : 'gone'
    if (book === 'gone') return void response.status(404).json(notFound)
    if (book === 'full') return void response.status(409).json({ errors: { form: shelfFull } satisfies FormErrors })
    response.status(201).json(book)
  })

  router.delete('/:id', async (request, response) => {
    const id = readId(request.params.id)
    if (id && (await deleteWish(db, response.locals.user!.id, id))) return void response.sendStatus(204)
    response.status(404).json(notFound)
  })

  return router
}

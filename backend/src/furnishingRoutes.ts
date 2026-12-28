import { Router, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { decorationKinds, type DecorationKind, type DecorationPlace, type MovedDecoration } from '../../shared/decorations.ts'
import { maxDogName, type DogPlace } from '../../shared/dog.ts'
import { soldTypes, type ShelfType, type SoldType } from '../../shared/shelf.ts'
import { tooFewCoins } from '../../shared/shop.ts'
import { cleanUsername } from './accounts.ts'
import { isId, type Unknown } from './bookRoutes.ts'
import type { Database } from './database.ts'
import {
  buyDecoration,
  buyDog,
  buySection,
  buyTop,
  buyType,
  changeColor,
  changeType,
  findOwnShelf,
  moveDecorations,
  moveDog,
  nameDog,
  placeExtension,
  putExtensionAway,
} from './furnishing.ts'

// The app never sends this.
const notValid = 'This request is not valid.'
const notOwned = 'You don’t have this shelf yet.'
const noneAway = 'You have no such extension that is put away.'
const noDog = 'You don’t have a dog yet.'
const longName = `Use at most ${maxDogName} characters.`

const isSold = (type: unknown): type is SoldType => soldTypes.includes(type as SoldType)
const isType = (type: unknown): type is ShelfType => type === 'oak' || isSold(type)
const isColor = (color: unknown): color is string => typeof color === 'string' && /^#[\dA-F]{6}$/i.test(color)

const isDecoration = (kind: unknown): kind is DecorationKind => decorationKinds.includes(kind as DecorationKind)

/** Returns nothing if anything is wrong with one of them. Whether they are on the shelf is checked later. */
function readMoved(list: unknown): MovedDecoration[] | undefined {
  if (!Array.isArray(list)) return
  const moved: MovedDecoration[] = []
  for (const entry of list) {
    const { id, place }: Unknown<MovedDecoration> = entry ?? {}
    if (!isId(id) || place === undefined) return
    const { bay, x }: Unknown<DecorationPlace> = place ?? { bay: 0, x: 0 }
    if (!Number.isSafeInteger(bay) || !Number.isFinite(x)) return
    moved.push({ id, place: place && { bay: bay as number, x: x as number } })
  }
  return moved
}

/** Returns nothing if anything is wrong with it. Whether it is in front of the shelf is checked later. */
function readDogPlace(body: unknown): DogPlace | undefined {
  const { x, away }: Unknown<DogPlace> = body ?? {}
  if (Number.isFinite(x) && typeof away === 'boolean') return { x: x as number, away }
}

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

  router.post('/tops', async (_request, response) => {
    send(response, await buyTop(db, response.locals.user!.id), tooFewCoins)
  })

  for (const [path, kind] of [['/sections', 'section'], ['/tops', 'top']] as const) {
    // Puts one of them away, or places it again.
    router.put(path, async (request, response) => {
      const away: unknown = request.body?.away
      if (typeof away !== 'boolean') return refuse(response)
      const { id } = response.locals.user!
      if (!away) return send(response, await placeExtension(db, id, kind), noneAway)
      const shelf = await putExtensionAway(db, id, kind)
      if (typeof shelf === 'string') return send(response, undefined, shelf)
      send(response, shelf, '')
    })
  }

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

  router.post('/decorations', async (request, response) => {
    const kind: unknown = request.body?.kind
    if (!isDecoration(kind)) return refuse(response)
    send(response, await buyDecoration(db, response.locals.user!.id, kind), tooFewCoins)
  })

  // Several can have moved since the last request, so their places arrive together, like those of the books.
  router.put('/decorations', async (request, response) => {
    const moved = readMoved(request.body)
    if (!moved || !(await moveDecorations(db, response.locals.user!.id, moved))) return refuse(response)
    response.sendStatus(204)
  })

  router.post('/dog', async (_request, response) => {
    send(response, await buyDog(db, response.locals.user!.id), tooFewCoins)
  })

  router.put('/dog', async (request, response) => {
    const place = readDogPlace(request.body)
    if (!place || !(await moveDog(db, response.locals.user!.id, place))) return refuse(response)
    response.sendStatus(204)
  })

  router.put('/dog/name', async (request, response) => {
    const name: unknown = request.body?.name
    if (typeof name !== 'string') return refuse(response)
    // Friends see it like a username, so nothing invisible is left in it either.
    const clean = cleanUsername(name)
    if ([...clean].length > maxDogName) {
      return void response.status(400).json({ errors: { form: longName } satisfies FormErrors })
    }
    send(response, await nameDog(db, response.locals.user!.id, clean), noDog)
  })

  return router
}

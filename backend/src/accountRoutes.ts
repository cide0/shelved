import {
  raw,
  Router,
  type CookieOptions,
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express'
import { maxPictureSize, pictureTooLarge, type FormErrors, type User } from '../../shared/accounts.ts'
import { bookLanguages, type BookLanguage } from '../../shared/recommendations.ts'
import {
  accountKey,
  checkLogin,
  isUnchanged,
  cleanUsername,
  createAccount,
  findPicture,
  isTaken,
  passwordProblem,
  setBookLanguage,
  setPassword,
  setPicture,
  setUsername,
  usernameProblem,
} from './accounts.ts'
import type { Captcha } from './captcha.ts'
import { countCoins } from './coins.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { endStreams } from './events.ts'
import { createLoginLimit } from './loginLimit.ts'
import { shrinkPicture } from './pictures.ts'
import { findResetLink, useResetLink } from './resetLinks.ts'
import {
  createSession,
  deleteOtherSessions,
  deleteSession,
  findSession,
  sessionDays,
  startSession,
} from './sessions.ts'
import { visitorNetwork } from './visitor.ts'

declare global {
  namespace Express {
    interface Locals {
      // The logged-in user. Only missing in the calls listed in publicCalls.
      user?: User
    }
  }
}

// The only calls that work without a login. All others are refused, also those added later.
const publicCalls = new Set([
  'GET /captcha',
  'POST /sign-up',
  'POST /login',
  'POST /reset-link',
  'POST /reset-password',
])

const cookieName = 'shelved_session'

// Lax: other websites can link to the app, but their forms and scripts cannot use the login.
const cookieOptions = (onRailway: boolean): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  // Railway always serves the app over https, the local addresses use http.
  secure: onRailway,
})

function setSessionCookie(response: Response, token: string, onRailway: boolean): void {
  const maxAge = sessionDays * 24 * 60 * 60 * 1000
  response.cookie(cookieName, token, { ...cookieOptions(onRailway), maxAge })
}

function sessionToken(request: Request): string {
  const start = `${cookieName}=`
  const cookie = request.headers.cookie?.split('; ').find((cookie) => cookie.startsWith(start))
  return cookie?.slice(start.length) ?? ''
}

export function requireLogin(db: Database, onRailway: boolean): RequestHandler {
  return async (request, response, next) => {
    if (publicCalls.has(`${request.method} ${request.path}`)) return next()
    const token = sessionToken(request)
    const session = token ? await findSession(db, token) : undefined
    if (!session) return void response.status(401).json({ error: 'Log in first.' })
    if (session.renewed) setSessionCookie(response, token, onRailway)
    response.locals.user = session.user
    next()
  }
}

/** Browsers say from which website a call comes. Only the app itself can change something. */
export const refuseOtherSites: RequestHandler = (request, response, next) => {
  if (request.method === 'GET' || request.method === 'HEAD') return next()
  const { origin = '', host } = request.headers
  if (URL.parse(origin)?.host === host) return next()
  response.status(403).json({ error: 'This call comes from another website.' })
}

interface Options {
  db: Database
  captcha: Captcha
  onRailway: boolean
}

export function accountRoutes({ db, captcha, onRailway }: Options): Router {
  const router = Router()
  const loginLimit = createLoginLimit()
  const refuse = (response: Response, errors: FormErrors, status = 400) =>
    void response.status(status).json({ errors })
  const taken: FormErrors = { username: 'This username is already taken.' }
  // The same for all of them, whether they are used, replaced, too old or made up.
  const brokenLink: FormErrors = { link: 'This link no longer works.' }

  function logIn(response: Response, user: User, token: string): void {
    setSessionCookie(response, token, onRailway)
    response.json(user)
  }

  /** The login and the change of a password share the limit for wrong passwords. */
  async function tryPassword(request: Request, who: string | number, password: string) {
    const network = visitorNetwork(request, onRailway)
    const key = await accountKey(db, who)
    const minutes = loginLimit.attempt(network, key)
    if (minutes > 0) {
      const time = minutes === 1 ? '1 minute' : `${minutes} minutes`
      return { blocked: `Too many wrong passwords. Try again in ${time}.` }
    }
    const checked = await checkLogin(db, who, password)
    if (checked) loginLimit.clear(network, key)
    return { checked }
  }

  router.get('/captcha', async (_request, response) => {
    response.json(await captcha.challenge())
  })

  router.post('/sign-up', async (request, response) => {
    const { username, password, captcha: payload } = readForm(request)
    const errors: FormErrors = {
      username: usernameProblem(username),
      password: passwordProblem(password),
      captcha: payload ? undefined : 'Tick the box to show that you are not a robot.',
    }
    if (Object.values(errors).some(Boolean)) return refuse(response, errors)

    // After a taken name, the solved captcha still works for another try.
    const notValid = { captcha: 'This check is no longer valid. Tick the box again.' }
    const solved = await captcha.check(payload)
    if (!solved) return refuse(response, notValid)
    if (await isTaken(db, username)) return refuse(response, taken)
    if (!captcha.use(solved)) return refuse(response, notValid)

    const network = visitorNetwork(request, onRailway)
    const user = await createAccount(db, { username, password, network })
    if (user === 'taken') return refuse(response, taken)
    if (user === 'limit') {
      const form = 'Too many new accounts from your internet connection. Try again in an hour.'
      return refuse(response, { form }, 429)
    }
    response.status(201)
    logIn(response, user, await createSession(db, user.id))
  })

  router.post('/login', async (request, response) => {
    const { username, password } = readForm(request)
    const errors: FormErrors = {
      username: username ? undefined : 'Enter your username.',
      password: password ? undefined : 'Enter your password.',
    }
    if (Object.values(errors).some(Boolean)) return refuse(response, errors)

    const { checked, blocked } = await tryPassword(request, username, password)
    if (blocked) return refuse(response, { password: blocked }, 429)
    const token = checked && (await startSession(db, checked))
    if (!token) return refuse(response, { password: 'Wrong username or password.' })
    logIn(response, checked.user, token)
  })

  router.post('/logout', async (request, response) => {
    await deleteSession(db, sessionToken(request))
    endStreams(response.locals.user!.id)
    response.clearCookie(cookieName, cookieOptions(onRailway)).sendStatus(204)
  })

  // The token is only in the body, as addresses end up in logs.
  router.post('/reset-link', async (request, response) => {
    const username = await findResetLink(db, readForm(request).token)
    if (!username) return refuse(response, brokenLink, 404)
    response.json({ username })
  })

  router.post('/reset-password', async (request, response) => {
    const { token, password } = readForm(request)
    const problem = passwordProblem(password)
    if (problem) return refuse(response, { newPassword: problem })
    const username = await useResetLink(db, token, password)
    if (!username) return refuse(response, brokenLink, 404)
    loginLimit.clear(visitorNetwork(request, onRailway), await accountKey(db, username))
    response.sendStatus(204)
  })

  router.get('/me', (_request, response) => {
    response.json(response.locals.user)
  })

  router.get('/me/coins', async (_request, response) => {
    response.json({ coins: await countCoins(db, response.locals.user!.id) })
  })

  router.put('/me/username', async (request, response) => {
    const { username } = readForm(request)
    const problem = usernameProblem(username)
    if (problem) return refuse(response, { username: problem })
    const user = await setUsername(db, response.locals.user!.id, username)
    if (user === 'taken') return refuse(response, taken)
    response.json(user)
  })

  router.put('/me/book-language', async (request, response) => {
    const language: unknown = request.body?.language
    const isKnown = typeof language === 'string' && Object.hasOwn(bookLanguages, language)
    if (!isKnown) return refuse(response, { form: 'This language is not available.' })
    response.json(await setBookLanguage(db, response.locals.user!.id, language as BookLanguage))
  })

  router.put('/me/password', async (request, response) => {
    const { currentPassword, newPassword } = readForm(request)
    const errors: FormErrors = {
      currentPassword: currentPassword ? undefined : 'Enter your current password.',
      newPassword: passwordProblem(newPassword),
    }
    if (Object.values(errors).some(Boolean)) return refuse(response, errors)

    const { id } = response.locals.user!
    const { checked, blocked } = await tryPassword(request, id, currentPassword)
    if (blocked) return refuse(response, { currentPassword: blocked }, 429)
    const isChanged =
      checked &&
      (await db.transaction(async (tx) => {
        if (!(await isUnchanged(tx, checked))) return false
        await setPassword(tx, id, newPassword)
        // Whoever knew the old password is logged out.
        await deleteOtherSessions(tx, id, sessionToken(request))
        return true
      }))
    if (!isChanged) return refuse(response, { currentPassword: 'Wrong password.' })
    endStreams(id)
    response.json(checked.user)
  })

  const answerTooLarge: ErrorRequestHandler = (error, _request, response, next) =>
    error.status === 413 ? refuse(response, { picture: pictureTooLarge }, 413) : next(error)

  router.use(
    '/me/picture',
    raw({ type: 'application/octet-stream', limit: maxPictureSize }),
    answerTooLarge,
  )
  router.put('/me/picture', async (request, response) => {
    const file: unknown = request.body
    const picture = await shrinkPicture(Buffer.isBuffer(file) ? file : Buffer.alloc(0))
    if (typeof picture === 'string') return refuse(response, { picture })
    response.json(await setPicture(db, response.locals.user!.id, picture))
  })

  router.delete('/me', async (_request, response) => {
    if (!(await deleteUser(db, response.locals.user!.id))) {
      return void response.status(403).json({ error: 'The admin account cannot be deleted.' })
    }
    response.clearCookie(cookieName, cookieOptions(onRailway)).sendStatus(204)
  })

  router.get('/users/:id/picture', async (request, response, next) => {
    const { id } = request.params
    const found = /^\d{1,9}$/.test(id) ? await findPicture(db, Number(id)) : undefined
    if (!found) return next()
    // With the version in the address, a new picture has a new address, so browsers can keep this one.
    const isCurrent = request.query.v === found.version
    response
      .set('Cache-Control', isCurrent ? 'private, max-age=31536000, immutable' : 'private, no-cache')
      .set('X-Content-Type-Options', 'nosniff')
      .type('image/webp')
      .send(found.picture)
  })

  return router
}

function readForm(request: Request) {
  const { username, password, currentPassword, newPassword, captcha, token } = request.body ?? {}
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  return {
    username: cleanUsername(username),
    password: text(password),
    currentPassword: text(currentPassword),
    newPassword: text(newPassword),
    captcha: text(captcha),
    token: text(token),
  }
}

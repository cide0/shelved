import { Router, type CookieOptions, type Request, type RequestHandler, type Response } from 'express'
import type { FormErrors, User } from '../../shared/accounts.ts'
import {
  checkLogin,
  cleanUsername,
  createAccount,
  isTaken,
  lowerCase,
  passwordProblem,
  usernameProblem,
} from './accounts.ts'
import type { Captcha } from './captcha.ts'
import type { Database } from './database.ts'
import { createLoginLimit } from './loginLimit.ts'
import { createSession, deleteSession, findSession, sessionDays } from './sessions.ts'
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
const publicCalls = new Set(['GET /captcha', 'POST /sign-up', 'POST /login'])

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

  async function logIn(response: Response, user: User): Promise<void> {
    setSessionCookie(response, await createSession(db, user.id), onRailway)
    response.json(user)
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
    const taken = { username: 'This username is already taken.' }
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
    await logIn(response, user)
  })

  router.post('/login', async (request, response) => {
    const { username, password } = readForm(request)
    const errors: FormErrors = {
      username: username ? undefined : 'Enter your username.',
      password: password ? undefined : 'Enter your password.',
    }
    if (Object.values(errors).some(Boolean)) return refuse(response, errors)

    const network = visitorNetwork(request, onRailway)
    const name = await lowerCase(db, username)
    const minutes = loginLimit.attempt(network, name)
    if (minutes > 0) {
      const time = minutes === 1 ? '1 minute' : `${minutes} minutes`
      const blocked = { password: `Too many wrong passwords. Try again in ${time}.` }
      return refuse(response, blocked, 429)
    }
    const user = await checkLogin(db, username, password)
    if (!user) return refuse(response, { password: 'Wrong username or password.' })
    loginLimit.clear(network, name)
    await logIn(response, user)
  })

  router.post('/logout', async (request, response) => {
    await deleteSession(db, sessionToken(request))
    response.clearCookie(cookieName, cookieOptions(onRailway)).sendStatus(204)
  })

  router.get('/me', (_request, response) => {
    response.json(response.locals.user)
  })

  return router
}

function readForm(request: Request) {
  const { username, password, captcha } = request.body ?? {}
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  return { username: cleanUsername(username), password: text(password), captcha: text(captcha) }
}

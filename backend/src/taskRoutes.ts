import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { maxGoal } from '../../shared/tasks.ts'
import { textOf } from './bookRoutes.ts'
import type { Database } from './database.ts'
import { isTimeZone, unknownZone } from './days.ts'
import { findTasks, saveGoal, tickOff } from './tasks.ts'

/** Everything below /api/tasks. The browser sends its time zone, as the tasks start again at midnight there. */
export function taskRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (request, response) => {
    const { zone } = request.query
    if (!isTimeZone(zone)) return void response.status(400).json(unknownZone)
    response.json(await findTasks(db, response.locals.user!.id, zone))
  })

  // The goal as it was typed in, or null to remove it.
  for (const kind of ['pages', 'books'] as const) {
    router.put(`/${kind}`, async (request, response) => {
      const { zone, goal }: { zone?: unknown; goal?: unknown } = request.body ?? {}
      if (!isTimeZone(zone)) return void response.status(400).json(unknownZone)
      const text = textOf(goal).trim()
      const number = goal === null ? null : /^\d{1,9}$/.test(text) ? Number(text) : 0
      if (number !== null && (number < 1 || number > maxGoal)) {
        const errors: FormErrors = { goal: `Use a number from 1 to ${maxGoal}.` }
        return void response.status(400).json({ errors })
      }
      response.json(await saveGoal(db, response.locals.user!.id, zone, kind, number))
    })
  }

  router.post('/pages/done', async (request, response) => {
    const zone: unknown = request.body?.zone
    if (!isTimeZone(zone)) return void response.status(400).json(unknownZone)
    const tasks = await tickOff(db, response.locals.user!.id, zone)
    if (tasks) return void response.json(tasks)
    response.status(409).json({ errors: { form: 'Set a goal first.' } satisfies FormErrors })
  })

  return router
}

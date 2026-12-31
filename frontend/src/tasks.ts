import type { TaskKind, Tasks } from '../../shared/tasks.ts'
import { earning } from './coins.ts'
import { timeZone } from './device.ts'
import { call, json } from './session.ts'

export const loadTasks = (use: (tasks: Tasks) => void) =>
  call(`/tasks?zone=${encodeURIComponent(timeZone())}`, undefined, use)

/** The goal as it was typed in, or null to remove it. */
export const saveGoal = (kind: TaskKind, goal: string | null, use: (tasks: Tasks) => void) =>
  // The user may have read enough for it already.
  earning(call(`/tasks/${kind}`, json('PUT', { goal, zone: timeZone() }), use))

/** The user has read enough pages today, also those that the app knows nothing of. */
export const tickOff = (use: (tasks: Tasks) => void) =>
  earning(call('/tasks/pages/done', json('POST', { zone: timeZone() }), use))

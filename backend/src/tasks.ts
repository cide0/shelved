import type { TaskKind, Tasks } from '../../shared/tasks.ts'
import { lockUser } from './books.ts'
import type { Database } from './database.ts'
import { today } from './days.ts'
import { countReadBooks, findTask, isPaid, payReadBooks, payTask } from './readBooks.ts'
import { countReadPages, payReadPages } from './readPages.ts'
import { tasks } from './schema.ts'

export async function findTasks(db: Database, user: number, zone: string): Promise<Tasks> {
  const day = today(zone)
  const find = async (kind: TaskKind) => {
    const { goal = null, paidOn = null } = (await findTask(db, user, kind)) ?? {}
    return { goal, done: isPaid(kind, paidOn, day) }
  }
  return {
    pages: { ...(await find('pages')), read: await countReadPages(db, user, day) },
    books: { ...(await find('books')), read: await countReadBooks(db, user, day) },
  }
}

/** Without a goal, the task rests. If enough was read for the new goal already, it is paid at once. */
export const saveGoal = (db: Database, user: number, zone: string, kind: TaskKind, goal: number | null): Promise<Tasks> =>
  db.transaction(async (tx) => {
    await lockUser(tx, user)
    await tx
      .insert(tasks)
      .values({ userId: user, kind, goal })
      .onConflictDoUpdate({ target: [tasks.userId, tasks.kind], set: { goal } })
    await (kind === 'books' ? payReadBooks : payReadPages)(tx, user, today(zone))
    return findTasks(tx, user, zone)
  })

/** The user has read enough pages today. Can be repeated, but is only paid once. Returns nothing without a goal. */
export const tickOff = (db: Database, user: number, zone: string): Promise<Tasks | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, user)
    const task = await findTask(tx, user, 'pages')
    if (!task?.goal) return
    const day = today(zone)
    if (!isPaid('pages', task.paidOn, day)) await payTask(tx, user, 'pages', day)
    return findTasks(tx, user, zone)
  })

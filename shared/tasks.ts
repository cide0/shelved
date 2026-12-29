// The tasks that users set for themselves, and what the backend and the browser tell each other about them.

/** For every task, each time its goal is reached. */
export const taskCoins = 100

/** Pages to read in a day, and books to read in a year. */
export type TaskKind = 'pages' | 'books'

export const maxGoal = 999

export interface Task {
  /** Null as long as the user has not set one. */
  goal: number | null
  /** Whether it was reached and paid in this day or year. It stays so, whatever happens to the goal afterwards. */
  done: boolean
}

export interface Tasks {
  /** The user ticks it off. Nobody counts the pages. */
  pages: Task
  books: Task & {
    /** How many were read this year. They are counted without a goal too. */
    read: number
  }
}

// The time of the dog. It stands still while nobody can see the dog, without any timers or frames.

export type Clock = ReturnType<typeof createClock>

/** For one thing after the other: only one can be waited for at a time. It does not run at first. */
export function createClock() {
  let isRunning = false
  /** How much time has passed until the clock was started the last time, and when that was. */
  let passed = 0
  let started = 0
  /** What is waited for: a moment, or the next frame. */
  let waiting: { until?: number; done: () => void } | undefined
  let cancel = () => {}

  const now = () => passed + (isRunning ? performance.now() - started : 0)

  function finish() {
    const { done } = waiting!
    waiting = undefined
    done()
  }

  function start() {
    if (!waiting || !isRunning) return
    if (waiting.until === undefined) {
      const frame = requestAnimationFrame(finish)
      cancel = () => cancelAnimationFrame(frame)
    } else {
      const timer = setTimeout(finish, waiting.until - now())
      cancel = () => clearTimeout(timer)
    }
  }

  const waitFor = (until?: number) =>
    new Promise<void>((done) => {
      waiting = { until, done }
      start()
    })

  function run(on: boolean) {
    if (on === isRunning) return
    cancel()
    passed = now()
    started = performance.now()
    isRunning = on
    start()
  }

  return {
    now,
    wait: (time: number) => waitFor(now() + time),
    /** Waits for the next frame and says how much time has passed, but never more than after a short hitch. */
    async frame(): Promise<number> {
      const before = now()
      await waitFor()
      return Math.min(60, now() - before)
    },
    /** Whoever waits for a moment goes on right away. */
    skip() {
      if (!isRunning || waiting?.until === undefined) return
      cancel()
      finish()
    },
    run,
    /** For good. Whoever still waits is never called again. */
    stop() {
      run(false)
      waiting = undefined
    },
  }
}

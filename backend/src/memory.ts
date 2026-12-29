/** Remembers answers for a while, so that nobody is asked for the same thing again and again. */
export function createMemory<Value>({ minutes, max }: { minutes: number; max: number }) {
  const entries = new Map<string, { value: Value; until: number }>()
  return {
    get(key: string): Value | undefined {
      const entry = entries.get(key)
      return entry && entry.until > Date.now() ? entry.value : undefined
    },
    set(key: string, value: Value, keep = minutes): void {
      entries.delete(key)
      entries.set(key, { value, until: Date.now() + keep * 60_000 })
      // The oldest one is the first.
      if (entries.size > max) entries.delete(entries.keys().next().value!)
    },
    delete: (key: string) => entries.delete(key),
  }
}

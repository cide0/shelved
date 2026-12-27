import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shelfWidth } from '../../../shared/shelf.ts'
import { createClock } from './clock.ts'
import { createDog, type DogNow } from './life.ts'
import { floorPoses, turnPictures } from './pictures.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const pass = (time: number) => vi.advanceTimersByTimeAsync(time)

describe('the clock', () => {
  it('waits for moments and frames', async () => {
    const clock = createClock()
    clock.run(true)
    let done = 0
    void clock.wait(100).then(() => done++)
    await pass(99)
    expect(done).toBe(0)
    await pass(1)
    expect(done).toBe(1)
    void clock.frame().then((time) => (done = time))
    await pass(17)
    expect(done).toBeGreaterThan(5)
    expect(done).toBeLessThan(18)
  })

  it('stands still without any timers, and goes on where it was', async () => {
    const clock = createClock()
    let done = false
    void clock.wait(100).then(() => (done = true))
    await pass(5000)
    expect([done, vi.getTimerCount()]).toEqual([false, 0])
    clock.run(true)
    await pass(60)
    clock.run(false)
    expect(vi.getTimerCount()).toBe(0)
    await pass(5000)
    expect(clock.now()).toBe(60)
    clock.run(true)
    await pass(39)
    expect(done).toBe(false)
    await pass(1)
    expect(done).toBe(true)
  })

  it('never calls anybody again after it was stopped', async () => {
    const clock = createClock()
    clock.run(true)
    let done = false
    void clock.wait(100).then(() => (done = true))
    clock.stop()
    clock.run(true)
    await pass(1000)
    expect([done, vi.getTimerCount()]).toEqual([false, 0])
  })
})

/** With 0.4, the dog first goes to the left and then to the right. */
function wake(bed = 850, sections = 0, random = 0.4) {
  vi.spyOn(Math, 'random').mockReturnValue(random)
  const clock = createClock()
  const onHeart = vi.fn()
  const life = createDog(clock, bed, () => shelfWidth(sections), onHeart)
  void life.live()
  clock.run(true)
  const { dog } = life
  /** Lets time pass until something is so, and calls `each` in between. */
  async function until(isSo: (dog: DogNow) => boolean, each = () => {}) {
    for (let time = 0; time < 90_000; time += 10) {
      if (isSo(dog)) return
      await pass(10)
      each()
    }
    throw new Error('It never happened.')
  }
  return { clock, life, dog, until, onHeart }
}

describe('the dog', () => {
  it('sleeps, gets up, walks to both sides and goes back to its bed', async () => {
    const { dog, until } = wake()
    const seen: string[] = []
    const places: number[] = []
    const look = () => {
      // It only stands for a moment before most of what it does next.
      if (dog.doing !== 'standing' && dog.doing !== seen.at(-1)) seen.push(dog.doing)
      places.push(dog.x)
    }
    await pass(5900)
    expect(dog).toMatchObject({ doing: 'sleeping', inBed: true, x: 850 })
    await until(({ inBed }) => !inBed, look)
    await until(({ inBed }) => inBed, look)
    await until(({ doing }) => doing === 'sleeping', look)
    const way = ['turning', 'walking']
    expect(seen).toEqual(['sleeping', 'awake', 'hopping', ...way, ...way, ...way, 'turning', 'hopping', 'awake', 'sleeping'])
    expect(Math.min(...places)).toBeLessThan(500)
    expect(dog).toMatchObject({ inBed: true, x: 850, y: 0, facing: 1, behindRim: false })
  })

  it('stays in front of the shelf, wherever its bed is', async () => {
    for (const [bed, sections] of [[210, 0], [890, 0], [2000, 2]] as const) {
      const { clock, dog, until } = wake(bed, sections)
      const places: number[] = []
      await until(({ doing }) => doing === 'walking')
      await until(({ doing }) => doing === 'hopping', () => places.push(dog.x))
      expect(Math.min(...places)).toBeGreaterThanOrEqual(80)
      expect(Math.max(...places)).toBeLessThanOrEqual(shelfWidth(sections) - 80)
      expect(Math.max(...places.map((x) => Math.abs(x - bed)))).toBeLessThan(660)
      clock.stop()
    }
  })

  it('moves by the same distance with each round of steps, with the head first', async () => {
    const { dog, until } = wake()
    await until(({ doing }) => doing === 'walking')
    expect(dog.facing).toBe(-1)
    /** Where the dog was when a round started. */
    const starts: number[] = []
    let before = 0
    await until(({ doing }) => doing !== 'walking', () => {
      if (dog.picture < before && dog.picture === 16) starts.push(dog.x)
      before = dog.picture
    })
    const lengths = starts.slice(1).map((x, i) => starts[i]! - x)
    expect(lengths.length).toBeGreaterThan(4)
    for (const length of lengths) expect(Math.abs(length - 64.7)).toBeLessThan(3)
  })

  it('turns with a new picture in every frame, and stands in the other direction right after the last one', async () => {
    const { dog, until } = wake()
    await until(({ doing }) => doing === 'turning')
    const { x } = dog
    const seen = [dog.picture]
    for (let time = 0; dog.doing === 'turning'; time++) {
      expect([dog.facing, dog.x]).toEqual([1, x])
      if (dog.picture !== seen.at(-1)) seen.push(dog.picture)
      await pass(1)
      expect(time).toBeLessThan(1500)
    }
    expect([seen[0], seen.at(-1)]).toEqual([0, turnPictures - 1])
    expect(seen.length).toBeGreaterThan(turnPictures - 5)
    // Small steps, also when a frame is late.
    for (const [i, picture] of seen.slice(1).entries()) expect([1, 2]).toContain(picture - seen[i]!)
    expect(dog.facing).toBe(-1)
    expect([floorPoses.stand, floorPoses.go]).toContain(dog.picture)
  })

  it('goes to the new place of its bed, also if that changes on the way', async () => {
    const { life, dog, until } = wake()
    await until(({ doing }) => doing === 'walking')
    life.moveBed(400)
    expect(dog.bed).toBe(400)
    await until(({ doing, x }) => doing === 'turning' && Math.abs(x - 280) < 4)
    life.moveBed(700)
    await until(({ doing }) => doing === 'hopping')
    expect(Math.abs(dog.x - 580)).toBeLessThan(10)
    // While the dog is in the air, the bed stays.
    life.moveBed(500)
    expect(dog.bed).toBe(700)
    await until(({ inBed }) => inBed)
    expect(dog).toMatchObject({ bed: 500, x: 500 })
  })

  it('is carried along in its bed, and does not get up then', async () => {
    const { life, dog } = wake()
    life.holdBed(true)
    life.moveBed(300)
    await pass(30_000)
    expect(dog).toMatchObject({ doing: 'sleeping', bed: 300, x: 300 })
    life.holdBed(false)
    await pass(1000)
    expect(dog.doing).toBe('awake')
  })

  it('wakes up when it is petted, wags its tail and sleeps on', async () => {
    const { life, dog, onHeart, until } = wake()
    await pass(1000)
    life.pet()
    expect(onHeart).toHaveBeenCalledTimes(1)
    await pass(700)
    expect(dog.doing).toBe('petted')
    const tail = new Set<number>()
    for (let i = 0; i < 9; i++) {
      tail.add(dog.picture)
      await pass(75)
    }
    expect([...tail].every((picture) => picture >= 18 && picture < 26)).toBe(true)
    expect(tail.size).toBe(8)
    await until(({ doing }) => doing === 'sleeping')
    expect(onHeart.mock.calls.length).toBeGreaterThan(3)
    await pass(5000)
    expect(dog.doing).toBe('sleeping')
  })

  it('stays happy for as long as it is stroked', async () => {
    const { life, dog } = wake()
    life.pet()
    life.stroke(true)
    await pass(20_000)
    expect(dog.doing).toBe('petted')
    life.stroke(false)
    await pass(1500)
    expect(dog.picture).toBeGreaterThanOrEqual(18)
    await pass(2000)
    expect(dog.doing).toBe('sleeping')
  })

  it('stops on its way to be petted, and then walks on', async () => {
    const { life, dog, until } = wake()
    await until(({ doing }) => doing === 'walking')
    await pass(1000)
    life.pet()
    await until(({ doing }) => doing === 'petted')
    const { x } = dog
    await pass(1000)
    expect(dog.x).toBe(x)
    expect(dog.picture).toBeGreaterThanOrEqual(40)
    expect(dog.picture).toBeLessThan(48)
    await until(({ doing }) => doing === 'walking')
    await pass(1000)
    expect(dog.x).toBeLessThan(x)
  })

  it('also notices it when it is petted while it turns or jumps', async () => {
    for (const moment of ['turning', 'hopping'] as const) {
      const { clock, life, until } = wake()
      await until(({ doing }) => doing === moment)
      life.pet()
      await until(({ doing }) => doing === 'petted')
      clock.stop()
    }
  })

  it('stands still while the clock does, and leaves nothing behind at any moment', async () => {
    for (const time of [1000, 6500, 7300, 8000, 11_000, 17_000]) {
      const { clock, dog } = wake()
      await pass(time)
      clock.run(false)
      const before = { ...dog }
      expect(vi.getTimerCount()).toBe(0)
      await pass(60_000)
      expect(dog).toEqual(before)
      clock.run(true)
      await pass(30)
      clock.stop()
      await pass(60_000)
      expect(vi.getTimerCount()).toBe(0)
    }
  })
})

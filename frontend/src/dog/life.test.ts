import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shelfWidth } from '../../../shared/shelf.ts'
import { createClock } from './clock.ts'
import { createDog, type DogNow } from './life.ts'
import { bedPoses, floorPoses, purrPictures, turnEnd, turnPictures } from './pictures.ts'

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

  it('skips what is left of a wait, but not while it stands still', async () => {
    const clock = createClock()
    let done = false
    void clock.wait(100).then(() => (done = true))
    clock.skip()
    await pass(0)
    expect(done).toBe(false)
    clock.run(true)
    clock.skip()
    await pass(0)
    expect([done, vi.getTimerCount()]).toEqual([true, 0])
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

/** The dog is asleep. With 0.4, it first goes to the left and then to the right when it is up. */
function start(bed = 850, sections = 0, random = 0.4) {
  vi.spyOn(Math, 'random').mockReturnValue(random)
  const clock = createClock()
  const onHeart = vi.fn()
  const life = createDog(clock, bed, () => shelfWidth(sections), onHeart)
  void life.live()
  clock.run(true)
  const { dog } = life
  /** Lets time pass until something is so, and calls `each` in between. */
  async function until(isSo: (dog: DogNow) => boolean, each = () => {}, step = 10) {
    for (let time = 0; time < 90_000; time += step) {
      if (isSo(dog)) return
      await pass(step)
      each()
    }
    throw new Error('It never happened.')
  }
  return { clock, life, dog, until, onHeart, resize: (now: number) => void (sections = now) }
}
function wake(...options: Parameters<typeof start>) {
  const all = start(...options)
  all.life.pet()
  return all
}

describe('the dog', () => {
  it('sleeps for as long as nobody clicks it', async () => {
    const { dog, onHeart } = start()
    await pass(3_600_000)
    expect(dog).toMatchObject({ doing: 'sleeping', inBed: true, x: 850 })
    expect(onHeart).not.toHaveBeenCalled()
  })

  it('gets up after a click, walks to both sides, goes back to its bed and sleeps until the next click', async () => {
    const { life, dog, until } = start()
    const seen: string[] = []
    const places: number[] = []
    const look = () => {
      // It only stands for a moment before most of what it does next.
      if (dog.doing !== 'standing' && dog.doing !== seen.at(-1)) seen.push(dog.doing)
      places.push(dog.x)
    }
    await pass(5900)
    life.pet()
    await until(({ inBed }) => !inBed, look)
    await until(({ inBed }) => inBed, look)
    await until(({ doing }) => doing === 'sleeping', look)
    const way = ['turning', 'walking']
    expect(seen).toEqual([
      'sleeping', 'petted', 'awake', 'hopping', ...way, ...way, ...way, 'turning', 'hopping', 'awake', 'sleeping',
    ])
    expect(Math.min(...places)).toBeLessThan(500)
    expect(dog).toMatchObject({ inBed: true, x: 850, y: 0, facing: 1, behindRim: false })
    await pass(600_000)
    expect(dog.doing).toBe('sleeping')
    life.pet()
    await pass(4800)
    expect(dog.inBed).toBe(false)
  })

  it('is petted in its bed after one click, and then jumps out', async () => {
    const { life, dog, until, onHeart } = start()
    await pass(5900)
    life.pet()
    expect(onHeart).toHaveBeenCalledTimes(1)
    const seen: string[] = []
    let time = 0
    let petted = 0
    await until(({ doing }) => doing === 'hopping', () => {
      time += 10
      if (dog.doing === 'petted') petted += 10
      const { look, stand, purr } = bedPoses
      const { picture } = dog
      if (!dog.inBed) return
      const pose = picture <= look ? 'wake' : picture <= stand ? 'rise' : picture < purr ? 'sit' : 'purr'
      if (pose !== seen.at(-1)) seen.push(pose)
    })
    // It looks up for a moment before it stands up.
    expect(seen).toEqual(['wake', 'sit', 'purr', 'sit', 'wake', 'rise'])
    expect(Math.abs(petted - 2400)).toBeLessThan(100)
    expect(Math.abs(time - 4500)).toBeLessThan(150)
    expect(onHeart.mock.calls.length).toBeGreaterThan(5)
  })

  it('goes through all pictures when it wakes up, stands up and lies down, slowly at both ends', async () => {
    const { dog, until } = wake()
    const { sleep, look, stand, purr } = bedPoses
    /** The pictures of all frames until something is so. */
    async function watch(isSo: () => boolean) {
      const pictures: number[] = []
      await until(isSo, () => pictures.push(dog.picture), 16)
      return pictures
    }
    /** Without those where it stays for a moment. */
    const check = (pictures: number[], from: number, to: number) => {
      const steps = pictures.slice(1).map((picture, i) => Math.abs(picture - pictures[i]!))
      expect(pictures[0]).toBe(from)
      expect(pictures.at(-1)).toBe(to)
      expect(Math.max(...steps)).toBeLessThanOrEqual(2)
      expect([steps[0], steps.at(-1)! <= 1]).toEqual([0, true])
    }
    const waking = await watch(() => dog.doing === 'petted')
    // It skips the pictures of standing up.
    check(waking.map((picture) => (picture > look ? picture - 40 : picture)).slice(0, -1), sleep, purr - 40)
    await until(() => dog.doing === 'awake' && dog.picture === look)
    check(await watch(() => dog.picture === stand), look, stand)
    await until(({ inBed }) => !inBed)
    await until(({ inBed }) => inBed)
    // It stands still for a moment before, with a picture that looks the same.
    await until(() => dog.picture < stand - 1)
    check([stand - 1, stand - 1, ...(await watch(() => dog.picture === look))], stand - 1, look)
    await until(({ doing }) => doing === 'sleeping')
    check([look, ...(await watch(() => dog.picture === sleep))], look, sleep)
  })

  it('wakes up again right away when it is clicked while its head goes down', async () => {
    const { life, dog, until } = wake()
    await until(({ inBed }) => !inBed)
    await until(({ inBed, doing }) => inBed && doing === 'sleeping')
    await pass(400)
    const { picture } = dog
    expect(picture).toBeLessThan(bedPoses.look)
    expect(picture).toBeGreaterThan(bedPoses.sleep)
    life.pet()
    let low = picture
    await until(({ doing }) => doing === 'petted', () => (low = Math.min(low, dog.picture)))
    expect(low).toBeGreaterThan(picture - 3)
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

  it('turns with a new picture in every frame, and already moves to the other side before the turn is over', async () => {
    const { dog, until } = wake()
    await until(({ doing }) => doing === 'turning')
    const { x } = dog
    const seen = [{ ...dog }]
    for (let time = 0; dog.doing === 'turning'; time++) {
      expect(dog.facing).toBe(1)
      if (dog.picture !== seen.at(-1)!.picture) seen.push({ ...dog })
      await pass(1)
      expect(time).toBeLessThan(1100)
    }
    const pictures = seen.map(({ picture }) => picture)
    expect(pictures[0]).toBe(0)
    expect(pictures.at(-1)).toBeGreaterThan(turnEnd - 3)
    // Small steps, also when a frame is late.
    for (const [i, picture] of pictures.slice(1).entries()) expect([1, 2]).toContain(picture - pictures[i]!)
    // The first half is on the spot, and then it gets faster and faster.
    const placeAt = (part: number) => seen.find(({ picture }) => picture >= part * turnEnd)!.x
    expect(Math.abs(placeAt(0.5) - x)).toBeLessThan(0.5)
    expect(placeAt(0.8)).toBeLessThan(x - 3)
    expect(placeAt(0.95) - placeAt(0.8)).toBeLessThan(placeAt(0.8) - x)
    // It goes on in the middle of a round of steps, without a stop.
    expect(dog).toMatchObject({ doing: 'walking', facing: -1 })
    expect(dog.picture).toBeGreaterThan(floorPoses.walk)
    const after = dog.x
    await pass(100)
    expect(after - dog.x).toBeGreaterThan(6)
  })

  it('straightens fully in a turn when it stands afterwards, so that no other picture has to fade', async () => {
    const { life, dog, until } = wake()
    await until(({ doing }) => doing === 'turning')
    life.pet()
    let last = dog.picture
    while (dog.doing === 'turning') {
      last = dog.picture
      await pass(1)
    }
    expect(last).toBe(turnPictures - 1)
    expect(dog).toMatchObject({ facing: -1, fade: 0 })
  })

  it('never jumps to another place or changes its speed at once, from getting up to lying down', async () => {
    for (const random of [0.4, 0.6]) {
      const { clock, dog, until } = wake(850, 0, random)
      let before = { ...dog, speed: 0 }
      // Once in every frame.
      const step = 16
      const look = () => {
        const speed = (dog.x - before.x) / step
        // The dog on the sheet of the bed is as high as the dog that stands in it.
        const height = (now: DogNow) => (now.inBed ? 50 : now.y)
        expect(Math.abs(speed)).toBeLessThan(0.3)
        expect(Math.abs(speed - before.speed)).toBeLessThan(0.05)
        expect(Math.abs(height(dog) - height(before)) / step).toBeLessThan(0.8)
        before = { ...dog, speed }
      }
      await until(({ inBed }) => !inBed, look, step)
      await until(({ inBed }) => inBed, look, step)
      await until(({ doing }) => doing === 'sleeping', look, step)
      expect(dog).toMatchObject({ x: 850, y: 0, pitch: 0, lean: 0, squash: 1, fade: 0 })
      clock.stop()
    }
  })

  it('jumps over the front of its bed, and goes right on if it walks to the right then', async () => {
    const { dog, until } = wake(850, 2, 0.6)
    await until(({ doing }) => doing === 'hopping')
    expect(dog).toMatchObject({ y: 50, behindRim: true })
    expect(Math.abs(dog.x - 850)).toBeLessThan(1)
    let low = 1
    await until(({ behindRim }) => !behindRim, () => (low = Math.min(low, dog.squash)))
    expect(low).toBeLessThan(0.95)
    expect(dog.y).toBeGreaterThan(60)
    expect(dog.pitch).toBeLessThan(0)
    await until(({ doing }) => doing !== 'hopping')
    expect(dog).toMatchObject({ doing: 'walking', facing: 1 })
    for (let i = 0; i < 20; i++) {
      const { x } = dog
      await pass(40)
      expect(dog.x - x).toBeGreaterThan(1.5)
    }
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
    const { life, dog } = start()
    life.holdBed(true)
    life.moveBed(300)
    life.pet()
    await pass(30_000)
    expect(dog).toMatchObject({ doing: 'sleeping', bed: 300, x: 300 })
    life.holdBed(false)
    await pass(1000)
    expect(dog.doing).toBe('petted')
    await pass(3800)
    expect(dog.inBed).toBe(false)
  })

  it('wakes up right after a click, and more clicks pet it for longer before it gets up', async () => {
    const { life, dog, onHeart } = start()
    await pass(1000)
    life.pet()
    life.stroke(true)
    await pass(1)
    // Without waiting for the end of a breath.
    const { picture } = dog
    await pass(100)
    expect(dog.picture).toBeGreaterThan(picture)
    life.stroke(false)
    life.pet()
    expect(onHeart).toHaveBeenCalledTimes(2)
    await pass(1900)
    life.pet()
    await pass(2300)
    expect(dog).toMatchObject({ doing: 'petted', inBed: true })
    await pass(1500)
    expect(dog.inBed).toBe(false)
  })

  it('wags its tail for as long as it is stroked in its bed, and then gets up', async () => {
    const { life, dog, onHeart } = start()
    life.pet()
    life.stroke(true)
    await pass(20_000)
    expect(dog).toMatchObject({ doing: 'petted', inBed: true })
    expect(onHeart.mock.calls.length).toBeGreaterThan(3)
    const tail = new Set<number>()
    for (let i = 0; i < 70; i++) {
      tail.add(dog.picture)
      await pass(10)
    }
    const { purr } = bedPoses
    expect([...tail].every((picture) => picture >= purr && picture < purr + purrPictures)).toBe(true)
    expect(tail.size).toBe(purrPictures)
    life.stroke(false)
    await pass(3500)
    expect(dog.inBed).toBe(false)
  })

  it('enjoys it when it is petted while it goes to bed, and then sleeps', async () => {
    const { life, dog, until } = wake()
    await until(({ inBed }) => !inBed)
    await until(({ inBed }) => inBed)
    life.pet()
    await until(({ doing }) => doing === 'petted')
    expect(dog.inBed).toBe(true)
    await until(({ doing }) => doing === 'sleeping')
    await pass(60_000)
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

  it('turns back soon when the shelf gets shorter while it walks to the right', async () => {
    const { dog, life, until, resize } = wake(1700, 2)
    await until(({ doing, facing, x }) => doing === 'walking' && facing > 0 && x > 1500)
    const from = dog.x
    let last = 0
    resize(0)
    life.moveBed(890)
    await until(({ inBed, doing }) => inBed && doing === 'sleeping', () => (last = Math.max(last, dog.x)))
    expect(last).toBeLessThan(from + 100)
    expect(dog).toMatchObject({ bed: 890, x: 890 })
  })

  it('stands still while the clock does, and leaves nothing behind at any moment', async () => {
    for (const time of [100, 1000, 1600, 3000, 6000, 12_000, 80_000]) {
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

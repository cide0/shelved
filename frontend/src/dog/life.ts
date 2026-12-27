// What the wiener dog does all day: it sleeps, gets up now and then, strolls around and goes back to its bed. All sizes
// are in the pixels of the shelf, and all times in milliseconds.
import { shallowReactive } from 'vue'
import type { Clock } from './clock.ts'
import { bedPoses, floorPoses, turnPictures } from './pictures.ts'

export interface DogNow {
  doing: 'sleeping' | 'awake' | 'hopping' | 'standing' | 'turning' | 'walking' | 'petted'
  /** The middle of the bed. */
  bed: number
  /** Whether the dog lies or stands in its bed. Its picture is on the sheet of the bed then, or on its own for turns. */
  inBed: boolean
  picture: number
  /** The middle of the dog, and how high it is above the floor. */
  x: number
  y: number
  /** 1 is to the right. */
  facing: 1 | -1
  /** Whether the front of the bed hides its paws. */
  behindRim: boolean
}

/** One round of steps moves the dog this far, so that the paws stay where they are on the floor. */
const roundLength = 64.7
const speed = 0.092
/** The dog gets in and out of its bed this far from the middle, and it stands this high in there. */
const besideBed = 120
const bedHeight = 50
const hopTime = 520
const turnTime = 1400
/** How far it goes away from its bed, and how close to the ends of the shelf. */
const reach = 620
const margin = 210

const count = (pictures: number) => [...Array(pictures).keys()]
const back = (pictures: number) => count(pictures).reverse()
const breath = [...count(6), ...back(6)]

/** `onHeart` is called for each heart that comes up. */
export function createDog(clock: Clock, bed: number, shelfWidth: () => number, onHeart: () => void) {
  const dog = shallowReactive<DogNow>({
    doing: 'sleeping',
    bed,
    inBed: true,
    picture: bedPoses.sleep,
    x: bed,
    y: 0,
    facing: 1,
    behindRim: false,
  })
  /** Where the bed belongs. It only gets there when the dog is not in the air. */
  let bedGoal = bed
  let isBedHeld = false
  let isStroked = false
  let pettedUntil = 0
  const isPetted = () => isStroked || clock.now() < pettedUntil

  const inBed = (pose: keyof typeof bedPoses, picture = 0) => void (dog.picture = bedPoses[pose] + picture)
  const onFloor = (pose: keyof typeof floorPoses, picture = 0) => void (dog.picture = floorPoses[pose] + picture)

  async function play<Pose>(show: (pose: Pose, picture: number) => void, pose: Pose, pictures: number[], time: number) {
    for (const picture of pictures) {
      show(pose, picture)
      await clock.wait(time)
    }
  }

  function placeBed() {
    if (dog.doing === 'hopping') return
    dog.bed = bedGoal
    if (dog.inBed) dog.x = bedGoal
  }

  function stand() {
    dog.doing = 'standing'
    onFloor('stand')
  }

  /** While it is petted, the dog looks up, wags its tail and closes its eyes. */
  async function enjoy() {
    const wasAsleep = dog.doing === 'sleeping'
    dog.doing = 'petted'
    if (!dog.inBed) await play(onFloor, 'near', count(4), 60)
    else if (wasAsleep) await play(inBed, 'wake', count(5), 70)
    for (let i = 0; isPetted(); i++) {
      if (dog.inBed) inBed('purr', i % 8)
      else onFloor('pet', i % 8)
      if (i % 5 === 1) onHeart()
      await clock.wait(75)
    }
    if (dog.inBed) return
    await play(onFloor, 'near', back(4), 70)
    stand()
  }

  /** Being petted wakes it up, and afterwards it sleeps on for a while. */
  async function sleep(time: number) {
    let until = clock.now() + time
    dog.doing = 'sleeping'
    for (let i = 0; clock.now() < until || isBedHeld; i++) {
      if (isPetted()) {
        await enjoy()
        inBed('wake', 4)
        await clock.wait(900)
        if (isPetted()) continue
        await play(inBed, 'wake', back(4), 130)
        dog.doing = 'sleeping'
        until = Math.max(until, clock.now() + 6000)
      }
      inBed('sleep', breath[i % breath.length])
      await clock.wait(210)
    }
  }

  async function getUp() {
    if (dog.doing === 'sleeping') await play(inBed, 'wake', count(5), 130)
    dog.doing = 'awake'
    await clock.wait(700)
    if (isPetted()) await enjoy()
    dog.doing = 'awake'
    await play(inBed, 'rise', count(6), 85)
    await hop(true)
    stand()
  }

  async function lieDown() {
    await hop(false)
    dog.doing = 'awake'
    dog.inBed = true
    placeBed()
    await play(inBed, 'rise', back(6), 85)
    inBed('wake', 4)
    await clock.wait(500)
    await play(inBed, 'wake', back(4), 150)
  }

  /** Out of the bed to the right, or into it from the left. */
  async function hop(out: boolean) {
    const from = out ? dog.bed : dog.bed - besideBed
    const [low, high] = out ? [bedHeight, 0] : [0, bedHeight]
    dog.doing = 'hopping'
    dog.inBed = false
    for (let part = 0; part < 1; ) {
      dog.x = from + besideBed * part
      dog.y = low + (high - low) * part + 46 * Math.sin(Math.PI * part)
      dog.behindRim = out ? part < 0.3 : part > 0.72
      onFloor('hop', part < 0.28 ? 0 : part < 0.72 ? 1 : 2)
      part += (await clock.frame()) / hopTime
    }
    dog.x = from + besideBed
    dog.y = 0
    dog.behindRim = false
    dog.doing = 'standing'
    placeBed()
  }

  /**
   * The dog turns like a real one: the head goes first, then the body bends around while the paws step. It starts and
   * ends slowly, which is already in the pictures.
   */
  async function turn(facing: 1 | -1) {
    if (dog.facing === facing) return
    dog.doing = 'turning'
    let time = 0
    for (let picture = 0; picture < turnPictures; picture = Math.round((time / turnTime) * turnPictures)) {
      dog.picture = picture
      time += await clock.frame()
    }
    dog.facing = facing
    stand()
  }

  /** It always stops with its paws in order, so it only gets close to this place, or `exact` there. */
  async function walk(to: number, exact = false) {
    if (isPetted()) await enjoy()
    await turn(to > dog.x ? 1 : -1)
    if (isPetted()) await enjoy()
    const from = dog.x
    const rounds = Math.max(1, Math.round(Math.abs(to - from) / roundLength))
    const length = exact ? Math.abs(to - from) / rounds : roundLength
    dog.doing = 'walking'
    await play(onFloor, 'go', count(4), 55)
    let part = 0
    for (let round = 0; round < rounds; round++) {
      while (part < 1) {
        dog.x = from + dog.facing * length * (round + part)
        onFloor('walk', Math.floor(part * 16))
        part += ((await clock.frame()) * speed) / length
      }
      part -= 1
      if (!isPetted() || round === rounds - 1) continue
      part = 0
      dog.x = from + dog.facing * length * (round + 1)
      await play(onFloor, 'go', back(4), 45)
      await enjoy()
      dog.doing = 'walking'
      await play(onFloor, 'go', count(4), 55)
    }
    dog.x = from + dog.facing * length * rounds
    await play(onFloor, 'go', back(4), 55)
    stand()
  }

  async function lookAround(time: number) {
    const until = clock.now() + time
    await play(onFloor, 'look', count(4), 65)
    for (let i = 0; clock.now() < until && !isPetted(); i++) {
      onFloor('idle', i % 8)
      await clock.wait(110)
    }
    if (isPetted()) return enjoy()
    await play(onFloor, 'look', back(4), 65)
    stand()
  }

  /** From one side to the other, two or three times. */
  async function stroll() {
    let toRight = Math.random() < 0.5
    for (let ways = 2 + Math.floor(Math.random() * 2); ways > 0; ways--) {
      toRight = !toRight
      const first = Math.max(margin, dog.bed - reach)
      const last = Math.min(shelfWidth() - margin, dog.bed + reach)
      const inset = (last - first) * 0.3 * Math.random()
      await walk(toRight ? last - inset : first + inset)
      await lookAround(1800 + 1800 * Math.random())
    }
  }

  /** The bed may be moved while the dog is on its way, also when it is almost there. */
  async function goHome() {
    const isThere = () => Math.abs(dog.bed - besideBed - dog.x) <= 3
    while (!isThere() || dog.facing < 0) {
      if (!isThere()) await walk(dog.bed - besideBed, true)
      await turn(1)
      if (isPetted()) await enjoy()
    }
  }

  return {
    dog,
    /** Never ends. When the clock stands still, so does the dog, and when it is stopped, nothing is left of this. */
    async live() {
      for (let time = 6000; ; time = 11_000 + 9000 * Math.random()) {
        await sleep(time)
        await getUp()
        await stroll()
        await goHome()
        await lieDown()
      }
    },
    /** A click or a tap, or the start of stroking it. */
    pet() {
      pettedUntil = Math.max(pettedUntil, clock.now() + 2400)
      onHeart()
    },
    stroke(on: boolean) {
      if (isStroked && !on) pettedUntil = Math.max(pettedUntil, clock.now() + 1600)
      isStroked = on
    },
    /** The dog in it is carried along. Otherwise, it finds its way to the new place. */
    moveBed(x: number) {
      bedGoal = x
      placeBed()
    },
    /** The dog does not get up while somebody carries its bed. */
    holdBed: (on: boolean) => void (isBedHeld = on),
  }
}

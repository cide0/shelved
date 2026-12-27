// What the wiener dog does all day: it sleeps until somebody clicks it, strolls around once and goes back to its bed. All
// sizes are in the pixels of the shelf, and all times in milliseconds.
import { shallowReactive } from 'vue'
import type { Clock } from './clock.ts'
import { bedPoses, floorPoses, turnEnd } from './pictures.ts'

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
  /** How far it is turned around the place between its paws, in degrees. Its nose is up when this is below 0. */
  pitch: number
  /** How far its body is ahead of its paws. */
  lean: number
  /** How high its body is, compared to when it just stands. */
  squash: number
  /** The picture before this one, and how much of the change to this one is left, from 1 to 0. */
  before: { sheet: 'floor' | 'turn' | 'bed'; picture: number }
  fade: number
}

/** One round of steps moves the dog this far, so that the paws stay where they are on the floor. */
const roundLength = 64.7
const speed = 0.092
/** While it speeds up to its first round, and while it stops. */
const startWay = 10
const stopWay = 8
/** The dog gets in and out of its bed this far from the middle, and it stands this high in there. */
export const besideBed = 120
const bedHeight = 50
const turnTime = 960
/** In a turn, it starts to walk at this time, and it is in the middle of a round when the turn is over. */
const goTime = 570
const partAfterTurn = 14 / 16
const turnWay = (speed * (turnTime - goTime)) / 2
/** For less than this, it takes smaller steps. */
const shortWay = turnWay + startWay + roundLength + stopWay
/** It is still this fast when a walk goes over into a turn, and stops in this time. */
const slowSpeed = 0.035
const slowTime = 170

/** The parts of a jump: it crouches, pushes itself off, flies, and gives in a little when it lands. */
const crouchTime = 190
const crouchWay = 7
const pushWay = 10
const landWay = 18
const flightTime = 340
const flightSpeed = (besideBed - pushWay - landWay) / flightTime
const flightHeight = 47
const landTime = 240
/** How far it goes away from its bed, and how close to the ends of the shelf. */
const reach = 620
const margin = 210

const count = (pictures: number) => [...Array(pictures).keys()]
const back = (pictures: number) => count(pictures).reverse()
const breath = [...count(6), ...back(6)]

/** From one value to another, with this slope at the beginning, and none at the end. */
const ease = (from: number, to: number, part: number, slope = 0) =>
  from + (to - from) * part * part * (3 - 2 * part) + slope * part * (1 - part) ** 2
/** How much higher the middle of the dog is when it is turned, so that its lowest paws are on the floor. */
const lift = (pitch: number) => (pitch < 0 ? -52 : 25) * Math.sin((pitch * Math.PI) / 180)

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
    pitch: 0,
    lean: 0,
    squash: 1,
    before: { sheet: 'bed', picture: bedPoses.sleep },
    fade: 0,
  })
  /** How fast it is, always in the direction it looks to. */
  let pace = 0
  /** The time that the last movement did not need, so that the next one follows without a hitch. */
  let rest = 0
  let fadeTime = 1
  /** How much time it still gives in after a jump. */
  let landing = 0
  /** Where the bed belongs. It only gets there when the dog is not in the air. */
  let bedGoal = bed
  let isBedHeld = false
  /** It was clicked in its sleep and has not got up yet. */
  let isWoken = false
  let isStroked = false
  let pettedUntil = 0
  const isPetted = () => isStroked || clock.now() < pettedUntil

  const inBed = (pose: keyof typeof bedPoses, picture = 0) => void (dog.picture = bedPoses[pose] + picture)
  const onFloor = (pose: keyof typeof floorPoses, picture = 0) => void (dog.picture = floorPoses[pose] + picture)

  /** The next picture appears softly. */
  function fadeOver(time: number) {
    dog.before = { sheet: dog.inBed ? 'bed' : dog.doing === 'turning' ? 'turn' : 'floor', picture: dog.picture }
    dog.fade = 1
    fadeTime = time
  }

  async function frame() {
    const time = await clock.frame()
    if (dog.fade) dog.fade = Math.max(0, dog.fade - time / fadeTime)
    if (landing) {
      landing = Math.max(0, landing - time)
      const left = landing / landTime
      dog.squash = 1 - 0.65 * (1 - left) * left * left
    }
    return time
  }

  async function wait(time: number) {
    for (; time > 0 && (dog.fade || landing); time -= await frame());
    if (time > 0) await clock.wait(time)
  }

  /** Shows each moment of a movement, from 0 to 1. */
  async function move(time: number, show: (part: number) => void) {
    let passed = rest
    for (; passed < time; passed += await frame()) show(passed / time)
    rest = passed - time
    show(1)
  }

  /** Moves forward and gets to another speed evenly. `show` gets how much of the way and of the time is over. */
  async function glide(way: number, end: number, show: (covered: number, part: number) => void) {
    const from = dog.x
    const start = pace
    await move((2 * way) / (start + end), (part) => {
      const covered = (2 * start * part + (end - start) * part * part) / (start + end)
      dog.x = from + dog.facing * way * covered
      show(covered, part)
    })
    pace = end
  }

  async function play<Pose>(
    show: (pose: Pose, picture: number) => void,
    pose: Pose,
    pictures: number[],
    time: number,
    isSoft = false,
  ) {
    rest = 0
    for (const picture of pictures) {
      if (isSoft) fadeOver(time)
      show(pose, picture)
      await wait(time)
    }
  }

  function placeBed() {
    if (dog.doing === 'hopping') return
    dog.bed = bedGoal
    if (dog.inBed) dog.x = bedGoal
  }

  function stand() {
    pace = 0
    dog.doing = 'standing'
    onFloor('stand')
  }

  /** While it is petted, the dog looks up, wags its tail and closes its eyes. */
  async function enjoy() {
    dog.doing = 'petted'
    if (!dog.inBed) await play(onFloor, 'near', count(4), 60)
    for (let i = 0; isPetted(); i++) {
      if (dog.inBed) inBed('purr', i % 8)
      else onFloor('pet', i % 8)
      if (i % 5 === 1) onHeart()
      await wait(75)
    }
    if (dog.inBed) return
    await play(onFloor, 'near', back(4), 70)
    stand()
  }

  /** Without a click, it never wakes up. */
  async function sleep() {
    for (let i = 0; !isWoken || isBedHeld; i++) {
      inBed('sleep', breath[i % breath.length])
      await wait(210)
    }
  }

  /** It looks up in its bed for a moment, or for as long as it is petted or carried. */
  async function lookUp() {
    do {
      if (isPetted()) await enjoy()
      dog.doing = 'awake'
      inBed('wake', 4)
      await wait(400)
    } while (isPetted() || isBedHeld)
  }

  async function getUp() {
    await play(inBed, 'wake', count(5), 90)
    await lookUp()
    isWoken = false
    await play(inBed, 'rise', count(6), 85, true)
  }

  async function lieDown() {
    await hop(false)
    dog.doing = 'awake'
    dog.inBed = true
    dog.behindRim = false
    dog.y = 0
    dog.fade = 0
    // The same picture as before, but on the sheet of the bed.
    inBed('rise', 5)
    placeBed()
    await play(inBed, 'rise', back(5), 85, true)
    await lookUp()
    dog.doing = 'sleeping'
    await play(inBed, 'wake', back(4), 150)
  }

  /**
   * Out of the bed to the right, or into it from the left. Its paws stay where they are while it crouches and pushes
   * itself off, and also when it has landed. If it goes on to the right then, it does not stop.
   */
  async function hop(out: boolean, goesOn = false) {
    const from = out ? dog.bed : dog.bed - besideBed
    const [low, high] = out ? [bedHeight, 0] : [0, bedHeight]
    const start = dog.x
    dog.doing = 'hopping'
    dog.inBed = false
    dog.behindRim = out
    dog.y = low
    // The end of a turn may still fade, but the bed is empty from now on.
    if (out) dog.fade = 0
    onFloor('stand')
    await move(crouchTime, (part) => {
      dog.lean = ease(0, -crouchWay, part)
      dog.x = ease(start, from - crouchWay, part)
      dog.squash = ease(1, 0.9, part)
    })
    fadeOver(120)
    onFloor('hop')
    await glide(crouchWay + pushWay, flightSpeed, (_, part) => {
      dog.lean = dog.x - from
      dog.squash = 0.9 + 0.13 * part * part
      dog.pitch = -11 * part * part
      dog.y = low + lift(dog.pitch)
    })
    let pose = 0
    await glide(flightSpeed * flightTime, flightSpeed, (part) => {
      const next = part < 0.15 ? 0 : part < 0.62 ? 1 : 2
      if (next !== pose) {
        fadeOver(130)
        onFloor('hop', next)
        pose = next
      }
      dog.lean = ease(pushWay, -12, part)
      dog.squash = ease(1.03, 1, part)
      dog.pitch = ease(-11, 11, part, -30)
      dog.y = low + (high - low) * part + 4 * flightHeight * part * (1 - part) + lift(dog.pitch)
      // It is above the front of the bed when it gets behind it or in front of it.
      dog.behindRim = out ? part < 0.3 : part > 0.62
    })
    landing = landTime
    fadeOver(110)
    onFloor('stand')
    await glide(landWay, goesOn && !isPetted() ? speed : 0, (_, part) => {
      dog.lean = ease(-12, 0, part)
      dog.pitch = ease(11, 0, part)
      dog.y = high + lift(dog.pitch)
    })
    dog.x = from + besideBed
    // In its bed, it stands still before it lies down.
    while (!out && landing) await frame()
    dog.doing = 'standing'
    placeBed()
  }

  /**
   * The dog turns like a real one: the head goes first, then the body bends around while the paws step. What is left of
   * its speed runs out at the beginning. If it goes on after the turn, it already gets faster while its body follows.
   */
  async function turn(facing: 1 | -1, goesOn = false) {
    if (dog.facing === facing) return
    const from = dog.x
    const oldSpeed = dog.facing * pace
    let isGoing = false
    dog.doing = 'turning'
    await move(turnTime, (part) => {
      const time = part * turnTime
      dog.picture = Math.min(turnEnd - 1, Math.floor(part * turnEnd))
      const slowing = Math.min(time, slowTime)
      dog.x = from + oldSpeed * (slowing - slowing ** 2 / (2 * slowTime))
      if (time < goTime) isGoing = goesOn && !isPetted()
      else if (isGoing) dog.x += facing * turnWay * ((time - goTime) / (turnTime - goTime)) ** 2
    })
    fadeOver(150)
    dog.facing = facing
    if (!isGoing) return stand()
    dog.doing = 'walking'
    onFloor('walk', partAfterTurn * 16)
    pace = speed
  }

  /**
   * It always stops with its paws in order, so it only gets close to this place, or `exact` there. If it turns
   * afterwards, it does not stop fully before.
   */
  async function walk(to: number, exact = false, turnsThen = false): Promise<void> {
    if (isPetted() && !pace) await enjoy()
    const size = Math.min(1, Math.abs(to - dog.x) / shortWay)
    const facing = to > dog.x ? 1 : -1
    const hasTurned = dog.facing !== facing
    await turn(facing, size === 1)
    let part = 0
    if (hasTurned && pace) part = partAfterTurn
    else {
      if (isPetted() && !pace) await enjoy()
      dog.doing = 'walking'
      await glide(startWay * size, speed * size, (covered) => onFloor('go', Math.min(3, Math.floor(covered * 4))))
    }

    const way = Math.abs(to - dog.x) - stopWay * size
    let rounds = Math.max(part ? 2 : 1, Math.round(way / roundLength + part))
    const length = exact || size < 1 ? way / (rounds - part) : roundLength
    do {
      const first = part
      await glide(length * (1 - first), pace, (covered) =>
        onFloor('walk', Math.min(15, Math.floor((first + (1 - first) * covered) * 16))),
      )
      part = 0
      rounds--
    } while (rounds && !isPetted())

    const endSpeed = turnsThen && facing < 0 && size === 1 && !isPetted() ? slowSpeed : 0
    await glide(stopWay * size - (endSpeed * slowTime) / 2, endSpeed, (covered) =>
      onFloor('go', 3 - Math.min(3, Math.floor(covered * 4))),
    )
    if (endSpeed) return
    stand()
    if (!rounds) return
    await enjoy()
    if (exact || Math.abs(to - dog.x) > roundLength / 2) return walk(to, exact, turnsThen)
  }

  async function lookAround(time: number) {
    const until = clock.now() + time
    await play(onFloor, 'look', count(4), 65)
    for (let i = 0; clock.now() < until && !isPetted(); i++) {
      onFloor('idle', i % 8)
      await wait(110)
    }
    if (isPetted()) return enjoy()
    await play(onFloor, 'look', back(4), 65)
    stand()
  }

  /** Out of its bed and from one side to the other, two or three times. */
  async function stroll() {
    let toRight = Math.random() < 0.5
    function nextGoal() {
      toRight = !toRight
      const first = Math.max(margin, dog.bed - reach)
      const last = Math.min(shelfWidth() - margin, dog.bed + reach)
      const inset = (last - first) * 0.3 * Math.random()
      return toRight ? last - inset : first + inset
    }
    let goal = nextGoal()
    await hop(true, goal - dog.bed - besideBed > shortWay)
    for (let ways = 2 + Math.floor(Math.random() * 2); ways > 0; ways--) {
      await walk(goal)
      await lookAround(1800 + 1800 * Math.random())
      goal = nextGoal()
    }
  }

  /** The bed may be moved while the dog is on its way, also when it is almost there. */
  async function goHome() {
    const isThere = () => Math.abs(dog.bed - besideBed - dog.x) <= 3
    while (!isThere() || dog.facing < 0) {
      if (!isThere()) await walk(dog.bed - besideBed, true, true)
      await turn(1)
      if (isPetted()) await enjoy()
    }
  }

  return {
    dog,
    /** Never ends. When the clock stands still, so does the dog, and when it is stopped, nothing is left of this. */
    async live() {
      for (;;) {
        await sleep()
        await getUp()
        await stroll()
        await goHome()
        await lieDown()
      }
    },
    /** A click or a tap, or the start of stroking it. In its sleep, it wakes the dog, and more clicks don't hold it up. */
    pet() {
      onHeart()
      if (dog.doing === 'sleeping' && !isWoken) {
        isWoken = true
        clock.skip()
      }
      if (!isWoken) pettedUntil = Math.max(pettedUntil, clock.now() + 2400)
    },
    stroke(on: boolean) {
      if (isStroked && !on && !isWoken) pettedUntil = Math.max(pettedUntil, clock.now() + 1600)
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

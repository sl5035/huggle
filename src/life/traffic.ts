import { CAR_PAINT } from "../art/figures"
import type { ToneName } from "../art/tones"
import type { StreetNetwork } from "../decor/network"
import type { Random } from "../platform/random"
import { addFigure, type FigureBuffer } from "./figure"
import { hashUnit } from "./hash"
import { cutIntoPieces, refreshPieces } from "./pieces"
import { inRegion, type Region } from "./region"
import { junctionOffset, lightAt } from "./signals"
import { createSample, headingOf, sampleTrack, toTrack, type Track } from "./track"

/** How cars drive, in metres and seconds: a gentle version of the intelligent driver model. */
export const DRIVING = {
  /** Cars per metre of lane at the busiest hour. */
  perMeter: 1 / 16,
  most: 300,
  speed: [8, 11],
  turnSpeed: 4.5,
  accelerate: 2,
  brake: 3,
  hardestBrake: 9,
  gapMeters: 2,
  headwaySeconds: 1.2,
  taxiChance: 0.3,
  /** Of the cars on a bus route. */
  busChance: 0.12,
  /** Free road a car needs past a junction before it drives into it. */
  roomMeters: 2,
  slotMeters: 9,
  groundMeters: 0.06,
  /** A car held this long out of sight turns off the street, so a jam beyond the view clears. */
  patienceSeconds: 60
} as const

export type CarKind = "car" | "taxi" | "bus"

/** Two paths across a junction closer than this cannot both be driven at once: a car's width and a little more. */
const CONFLICT_METERS = 2.6

/** Half of each kind's length, bumper to bumper. */
export const HALF_LENGTH_METERS: Readonly<Record<CarKind, number>> = { car: 2.46, taxi: 2.46, bus: 5.86 }

/** One car, taxi or bus: its middle a distance along a lane, or along a turn across a junction. */
export interface Car {
  /** A number of its own, new for each car that comes into the town. */
  id: number
  onTurn: boolean
  path: number
  distance: number
  speed: number
  topSpeed: number
  /** The turn it will take at the end of its lane, or -1 where the lane leaves the map. */
  next: number
  /** How long it has been standing still. */
  waitedSeconds: number
  kind: CarKind
  tint: ToneName
  x: number
  z: number
  heading: number
}

interface LanePath {
  track: Track
  /** The turn at the lights it stops for, and its junction's place in the cycle; -1 where there are no lights. */
  group: number
  offset: number
  busRoute: boolean
  turns: number[]
}

interface TurnPath {
  track: Track
  to: number
  straight: boolean
  keepsLane: boolean
  /** The turns from the same lane into the other lanes of the same street beyond. */
  siblings: number[]
  /** The turns across the same junction from other lanes that pass too close to this one to be driven at once. */
  conflicts: number[]
}

export interface Traffic {
  readonly list: readonly Car[]
  readonly lanes: readonly { track: Track; group: number; offset: number }[]
  readonly count: number
  /** Drives everyone on by dt seconds at a moment, wakes the lanes in the live region, and lets go of cars that leave it. */
  update(dtSeconds: number, timeSeconds: number, live: Region, view: Region, busyness: number): void
  draw(buffer: FigureBuffer): void
}

/** Turns across a junction from different lanes conflict where their paths come within a car's width and a little more. */
function findConflicts(network: StreetNetwork, turns: TurnPath[]): void {
  const sample = createSample()
  const pointsOf = (track: Track): number[] => {
    const points: number[] = []
    for (let distance = 0; distance <= track.length; distance += 1) {
      sampleTrack(track, distance, false, sample)
      points.push(sample.x, sample.z)
    }
    return points
  }
  const byNode = new Map<number, number[]>()
  network.turns.forEach((turn, index) => {
    const node = network.lanes[turn.from]?.to ?? -1
    byNode.set(node, [...(byNode.get(node) ?? []), index])
  })
  for (const here of byNode.values()) {
    const points = here.map((index) => pointsOf((turns[index] as TurnPath).track))
    for (let a = 0; a < here.length; a++) {
      for (let b = a + 1; b < here.length; b++) {
        const turnA = here[a] as number
        const turnB = here[b] as number
        if (network.turns[turnA]?.from === network.turns[turnB]?.from) continue
        if (!comesClose(points[a] ?? [], points[b] ?? [], CONFLICT_METERS)) continue
        ;(turns[turnA] as TurnPath).conflicts.push(turnB)
        ;(turns[turnB] as TurnPath).conflicts.push(turnA)
      }
    }
  }
}

function comesClose(a: readonly number[], b: readonly number[], meters: number): boolean {
  for (let i = 0; i < a.length; i += 2) {
    for (let j = 0; j < b.length; j += 2) {
      if (Math.hypot((a[i] ?? 0) - (b[j] ?? 0), (a[i + 1] ?? 0) - (b[j + 1] ?? 0)) < meters) return true
    }
  }
  return false
}

/** The cars of the town: they fill the lanes near the view as those wake, keep their distance, and stop at red. */
export function createTraffic(network: StreetNetwork, seed: number, random: Random): Traffic {
  const lanes: LanePath[] = network.lanes.map((lane) => {
    const group = network.junctions[lane.to]?.groups[lane.toArm] ?? -1
    return { track: toTrack(lane.line), group, offset: group < 0 ? 0 : junctionOffset(seed, lane.to), busRoute: lane.busRoute, turns: [] }
  })
  const turns: TurnPath[] = network.turns.map((turn, index) => {
    lanes[turn.from]?.turns.push(index)
    return { track: toTrack(turn.line), to: turn.to, straight: turn.straight, keepsLane: turn.keepsLane, siblings: [], conflicts: [] }
  })
  network.turns.forEach((turn, index) => {
    const target = network.lanes[turn.to]
    for (const other of lanes[turn.from]?.turns ?? []) {
      const otherTarget = network.lanes[network.turns[other]?.to ?? -1]
      if (other !== index && otherTarget?.from === target?.from && otherTarget?.to === target?.to) turns[index]?.siblings.push(other)
    }
  })
  findConflicts(network, turns)
  const pieces = cutIntoPieces(
    lanes.map(({ track }) => track),
    () => true
  )
  const list: Car[] = Array.from({ length: DRIVING.most }, () => ({
    id: 0,
    onTurn: false,
    path: 0,
    distance: 0,
    speed: 0,
    topSpeed: 10,
    next: -1,
    waitedSeconds: 0,
    kind: "car",
    tint: "trim",
    x: 0,
    z: 0,
    heading: 0
  }))
  const firstOnLane = new Int32Array(lanes.length)
  const firstOnTurn = new Int32Array(turns.length)
  const carsOnTurn = new Int32Array(turns.length)
  /** The length of lane each lane has promised: to the cars on it and those turning into it, each with a gap behind. */
  const promised = new Float64Array(lanes.length)
  const nextOnPath = new Int32Array(DRIVING.most)
  const acceleration = new Float64Array(DRIVING.most)
  const sample = createSample()
  let count = 0
  let arrivals = 0
  let gapAhead = 0
  let speedAhead = 0

  const trackOf = (car: Car): Track => (car.onTurn ? (turns[car.path] as TurnPath).track : (lanes[car.path] as LanePath).track)
  const half = (car: Car): number => HALF_LENGTH_METERS[car.kind]

  const chooseTurn = (lane: number, bus: boolean): number => {
    const options = lanes[lane]?.turns ?? []
    let total = 0
    for (const option of options) total += turnWeight(option, bus)
    let pick = random.next() * total
    for (const option of options) {
      pick -= turnWeight(option, bus)
      if (pick < 0) return option
    }
    return options[0] ?? -1
  }
  /** Most cars go straight on and keep their lane; buses keep to their routes. */
  const turnWeight = (turn: number, bus: boolean): number => {
    const path = turns[turn] as TurnPath
    return (path.keepsLane ? 1 : 0.01) * (path.straight ? 3 : 1) * (bus && lanes[path.to]?.busRoute === true ? 4 : 1)
  }

  const place = (car: Car): void => {
    sampleTrack(trackOf(car), car.distance, false, sample)
    car.x = sample.x
    car.z = sample.z
    car.heading = headingOf(sample.alongX, sample.alongZ)
  }

  const add = (lane: number, distance: number, kind: CarKind, paint: number, pace: number, speed: number): Car | undefined => {
    const car = list[count]
    if (car === undefined) return undefined
    count++
    car.id = ++arrivals
    car.onTurn = false
    car.path = lane
    car.distance = distance
    car.topSpeed = DRIVING.speed[0] + (DRIVING.speed[1] - DRIVING.speed[0]) * pace
    car.speed = car.topSpeed * speed
    car.waitedSeconds = 0
    car.kind = kind
    car.tint = kind === "taxi" ? "taxiYellow" : (CAR_PAINT[Math.floor(paint * CAR_PAINT.length)] ?? "trim")
    car.next = chooseTurn(lane, kind === "bus")
    place(car)
    return car
  }

  const kindOf = (lane: number, unit: number): CarKind =>
    lanes[lane]?.busRoute === true && unit < DRIVING.busChance ? "bus" : unit > 1 - DRIVING.taxiChance ? "taxi" : "car"

  const fill = (piece: number, occupancy: number): void => {
    const wakes = pieces.wakes[piece] ?? 0
    const lane = pieces.track[piece] ?? 0
    const start = pieces.start[piece] ?? 0
    const length = (pieces.end[piece] ?? 0) - start
    const slots = Math.floor(length / DRIVING.slotMeters)
    let lastFilled = -2
    for (let slot = 0; slot < slots; slot++) {
      const unit = (k: number): number => hashUnit(seed + wakes, piece, 1 + slot * 8 + k)
      if (unit(0) >= occupancy) continue
      const kind = kindOf(lane, unit(1))
      // A bus is longer than its slot: it takes the ones either side of it too.
      if (kind === "bus" && lastFilled === slot - 1) continue
      add(lane, start + ((slot + 0.5) * length) / slots, kind, unit(2), unit(3), 0.6)
      if (kind === "bus") slot++
      lastFilled = slot
    }
  }

  /** The nearest car ahead on a path, from a start distance, behind a gap already measured: sets gapAhead and speedAhead. */
  const lookAlong = (first: number, from: number, already: number): void => {
    for (let other = first; other >= 0; other = nextOnPath[other] ?? -1) {
      const car = list[other] as Car
      if (car.distance <= from) continue
      const gap = already + car.distance - from - half(car)
      if (gap < gapAhead) {
        gapAhead = gap
        speedAhead = car.speed
      }
    }
  }

  const claim = (car: Car): number => 2 * half(car) + DRIVING.gapMeters

  /** Whether a lane has room for one more car: an empty lane always does, however short. */
  const hasRoom = (lane: number, car: Car): boolean => {
    const taken = promised[lane] ?? 0
    return (
      taken === 0 ||
      ((lanes[lane] as LanePath).track.length - taken >= claim(car) && roomOnLane(lane) >= DRIVING.roomMeters + 2 * half(car))
    )
  }

  /** The room a lane has at its start, behind the last car on it. */
  const roomOnLane = (lane: number): number => {
    let room = Number.POSITIVE_INFINITY
    for (let other = firstOnLane[lane] ?? -1; other >= 0; other = nextOnPath[other] ?? -1) {
      const car = list[other] as Car
      room = Math.min(room, car.distance - half(car))
    }
    return room
  }

  /** Whether a car on another lane is crossing the junction on a path too close to this turn. */
  const junctionBusy = (turn: number): boolean => {
    for (const other of (turns[turn] as TurnPath).conflicts) if ((carsOnTurn[other] ?? 0) > 0) return true
    return false
  }

  /** What a car sees ahead: the next car, a red light, a car crossing its path, or a junction with no room past it. */
  const lookAhead = (index: number, timeSeconds: number): void => {
    const car = list[index] as Car
    gapAhead = Number.POSITIVE_INFINITY
    speedAhead = 0
    const first = car.onTurn ? (firstOnTurn[car.path] ?? -1) : (firstOnLane[car.path] ?? -1)
    lookAlong(first, car.distance, -half(car))
    if (gapAhead < Number.POSITIVE_INFINITY) return
    const toEnd = trackOf(car).length - car.distance - half(car)
    if (car.onTurn) {
      lookAlong(firstOnLane[(turns[car.path] as TurnPath).to] ?? -1, 0, toEnd)
      return
    }
    const lane = lanes[car.path] as LanePath
    let turn = turns[car.next]
    // Where its own lane beyond is full, a car moves over into the next one along that has room.
    if (toEnd >= 0 && turn !== undefined && !hasRoom(turn.to, car)) {
      for (const sibling of turn.siblings) {
        if (!hasRoom((turns[sibling] as TurnPath).to, car)) continue
        car.next = sibling
        turn = turns[sibling]
        break
      }
    }
    if (toEnd >= 0) {
      const light = lane.group < 0 ? "green" : lightAt(lane.group, timeSeconds, lane.offset)
      const canStop = toEnd >= (car.speed * car.speed) / (2 * DRIVING.brake * 1.5)
      const blocked = turn !== undefined && (!hasRoom(turn.to, car) || junctionBusy(car.next))
      if (light === "red" || (light === "amber" && canStop) || blocked) {
        gapAhead = toEnd
        speedAhead = 0
        return
      }
    }
    if (turn === undefined) return
    lookAlong(firstOnTurn[car.next] ?? -1, 0, toEnd)
    if (gapAhead === Number.POSITIVE_INFINITY) lookAlong(firstOnLane[turn.to] ?? -1, 0, toEnd + turn.track.length)
  }

  /** The intelligent driver model, slowing ahead of a corner and never braking harder than a car can. */
  const accelerationOf = (index: number, timeSeconds: number): number => {
    const car = list[index] as Car
    lookAhead(index, timeSeconds)
    let topSpeed = car.topSpeed
    if (car.onTurn && !(turns[car.path] as TurnPath).straight) topSpeed = DRIVING.turnSpeed
    const turn = turns[car.next]
    if (!car.onTurn && turn !== undefined && !turn.straight) {
      const toEnd = Math.max(0, trackOf(car).length - car.distance)
      topSpeed = Math.min(topSpeed, Math.sqrt(DRIVING.turnSpeed ** 2 + 2 * DRIVING.brake * toEnd))
    }
    const free = 1 - (car.speed / topSpeed) ** 4
    if (gapAhead === Number.POSITIVE_INFINITY) return Math.max(-DRIVING.hardestBrake, DRIVING.accelerate * free)
    const wanted =
      DRIVING.gapMeters +
      Math.max(
        0,
        car.speed * DRIVING.headwaySeconds + (car.speed * (car.speed - speedAhead)) / (2 * Math.sqrt(DRIVING.accelerate * DRIVING.brake))
      )
    const crowded = wanted / Math.max(gapAhead, 0.1)
    return Math.max(-DRIVING.hardestBrake, DRIVING.accelerate * (free - crowded * crowded))
  }

  /** Drives one car on; false once it has left the map. */
  const drive = (car: Car, accelerationNow: number, dtSeconds: number): boolean => {
    car.speed = Math.max(0, car.speed + accelerationNow * dtSeconds)
    car.distance += car.speed * dtSeconds
    car.waitedSeconds = car.speed < 0.3 ? car.waitedSeconds + dtSeconds : 0
    for (let steps = 0; steps < 4 && car.distance >= trackOf(car).length; steps++) {
      const length = trackOf(car).length
      if (car.onTurn) {
        carsOnTurn[car.path] = (carsOnTurn[car.path] ?? 1) - 1
        car.path = (turns[car.path] as TurnPath).to
        car.onTurn = false
        car.next = chooseTurn(car.path, car.kind === "bus")
      } else {
        if (car.next < 0) return false
        // Too late to stop for a car that has just driven across its path or filled the lane past it: it waits, nose over the line.
        const turn = turns[car.next] as TurnPath
        if (junctionBusy(car.next) || !hasRoom(turn.to, car)) {
          car.distance = length
          car.speed = 0
          break
        }
        carsOnTurn[car.next] = (carsOnTurn[car.next] ?? 0) + 1
        promised[turn.to] = (promised[turn.to] ?? 0) + claim(car)
        promised[car.path] = (promised[car.path] ?? 0) - claim(car)
        car.path = car.next
        car.onTurn = true
        car.next = -1
      }
      car.distance -= length
    }
    place(car)
    return true
  }

  /** A car drives in from beyond the view, where its lane has room. */
  const topUp = (live: Region, view: Region): void => {
    if (pieces.awakeCount === 0) return
    const piece = pieces.awakeList[Math.floor(random.next() * pieces.awakeCount)] ?? 0
    const lane = pieces.track[piece] ?? 0
    const distance = pieces.start[piece] ?? 0
    sampleTrack((lanes[lane] as LanePath).track, distance, false, sample)
    if (!inRegion(live, sample.x, sample.z) || inRegion(view, sample.x, sample.z)) return
    for (let index = 0; index < count; index++) {
      const car = list[index] as Car
      if (!car.onTurn && car.path === lane && Math.abs(car.distance - distance) < DRIVING.slotMeters * 1.5) return
    }
    add(lane, distance, kindOf(lane, random.next()), random.next(), random.next(), 0.7)
  }

  return {
    list,
    lanes,
    get count() {
      return count
    },
    update(dtSeconds, timeSeconds, live, view, busyness) {
      refreshPieces(pieces, live)
      const wanted = pieces.awakeMeters * DRIVING.perMeter * busyness
      const target = Math.min(DRIVING.most * 0.95, wanted)
      const occupancy = wanted > 0 ? (DRIVING.perMeter * DRIVING.slotMeters * busyness * target) / wanted : 0
      for (let index = 0; index < pieces.wokenCount; index++) fill(pieces.wokenList[index] ?? 0, occupancy)
      firstOnLane.fill(-1)
      firstOnTurn.fill(-1)
      carsOnTurn.fill(0)
      promised.fill(0)
      for (let index = 0; index < count; index++) {
        const car = list[index] as Car
        const heads = car.onTurn ? firstOnTurn : firstOnLane
        nextOnPath[index] = heads[car.path] ?? -1
        heads[car.path] = index
        if (car.onTurn) carsOnTurn[car.path] = (carsOnTurn[car.path] ?? 0) + 1
        const lane = car.onTurn ? (turns[car.path] as TurnPath).to : car.path
        promised[lane] = (promised[lane] ?? 0) + claim(car)
      }
      // Everyone looks first, then everyone moves, so no car sees another half a step ahead.
      for (let index = 0; index < count; index++) acceleration[index] = accelerationOf(index, timeSeconds)
      let kept = 0
      for (let index = 0; index < count; index++) {
        const car = list[index] as Car
        const gaveUp = car.waitedSeconds > DRIVING.patienceSeconds && !inRegion(view, car.x, car.z)
        if (drive(car, acceleration[index] ?? 0, dtSeconds) && inRegion(live, car.x, car.z) && !gaveUp) {
          list[index] = list[kept] as Car
          list[kept] = car
          kept++
        }
      }
      count = kept
      if (dtSeconds > 0 && count < target) topUp(live, view)
    },
    draw(buffer) {
      for (let index = 0; index < count; index++) {
        const car = list[index] as Car
        const figure = addFigure(buffer, car.kind, car.x, DRIVING.groundMeters, car.z, car.heading)
        if (figure === undefined) return
        figure.tint = car.tint
      }
    }
  }
}

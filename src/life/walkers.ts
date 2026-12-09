import { DOG_COATS, LOOK_COUNT, SITTER_DROP_METERS, UMBRELLAS } from "../art/figures"
import { BENCH_SEAT_METERS } from "../art/models"
import type { StreetNetwork, WalkwayKind } from "../decor/network"
import type { Doorway, PropPlacement } from "../decor/plan"
import type { Random } from "../platform/random"
import { addFigure, type FigureBuffer } from "./figure"
import { hashUnit } from "./hash"
import { cutIntoPieces, refreshPieces } from "./pieces"
import { inRegion, type Region } from "./region"
import { junctionOffset, mayCross } from "./signals"
import { createSample, headingOf, nearestOnTrack, sampleTrack, toTrack, type Track } from "./track"

/** How people walk, in metres and seconds. */
export const WALKING = {
  /** People per metre of sidewalk or path at the busiest hour. */
  perMeter: 1 / 4,
  most: 900,
  speed: [1.15, 1.65],
  strideMeters: 1.6,
  /** How far to the right of a walkway's middle a person keeps. */
  side: [0.2, 0.95],
  shopChance: 0.12,
  homeChance: 0.03,
  benchChance: 0.1,
  dogChance: 0.08,
  insideSeconds: [6, 40],
  sitSeconds: [15, 60],
  /** A door or bench further than this from a walkway is left alone. */
  stopMeters: 8,
  /** Where people stand on the ground: on the road paint, so no foot sinks into it. */
  groundMeters: 0.07,
  /** Closer than this behind someone on their side of a walkway, a person slows to that person's pace. */
  followMeters: 1.1,
  /** How near two people's sides must be for one to be in the other's way. */
  laneMeters: 0.45
} as const

export type WalkerMode = "walk" | "wait" | "toSpot" | "inside" | "sit" | "fromSpot"

/** One person: walking a walkway, waiting at a crossing, or off to a door or a bench and back. */
export interface Walker {
  /** A number of their own, new for each person who comes into the town. */
  id: number
  way: number
  backward: boolean
  /** Metres walked along the way, in the direction of travel. */
  distance: number
  /** The way chosen at the end of this one, while waiting to cross. */
  next: number
  speed: number
  /** How fast they walked on their last step: their own speed, or slower behind someone. */
  pace: number
  side: number
  look: number
  /** The coat of the dog on the lead, or -1. */
  dog: number
  mode: WalkerMode
  timer: number
  phase: number
  spot: number
  seat: number
  fromX: number
  fromZ: number
  toX: number
  toZ: number
  leg: number
  x: number
  z: number
  heading: number
}

/** A place people stop at: a door they go in by, or a bench they sit on. */
interface Spot {
  kind: "shop" | "home" | "bench"
  /** Where a person walks to: just outside a door, or in front of a bench. */
  x: number
  z: number
  /** For a bench: its seat's middle, the way it faces, and the way along it. */
  seatX: number
  seatY: number
  seatZ: number
  heading: number
  alongX: number
  alongZ: number
}

interface Stop {
  spot: number
  /** Metres along the way, in its own direction, to the point nearest the spot. */
  distance: number
}

interface Way {
  track: Track
  from: number
  to: number
  kind: WalkwayKind
  /** For a crossing: the turn at the lights whose red it waits for, and its junction's place in the cycle; else -1. */
  group: number
  offset: number
  stops: Stop[]
}

export interface Walkers {
  readonly list: readonly Walker[]
  readonly ways: readonly { kind: WalkwayKind; track: Track }[]
  readonly count: number
  /** Moves everyone on by dt seconds at a moment, wakes the walkways in the live region, and lets go of those who leave it. */
  update(dtSeconds: number, timeSeconds: number, live: Region, view: Region, busyness: number): void
  /** Adds everyone out of doors to the frame, the given share of them under an umbrella. */
  draw(buffer: FigureBuffer, umbrellas: number): void
}

const SEATS_PER_BENCH = 2
/** Sets apart the hash that decides who carries an umbrella from the others drawn from a person's number. */
const UMBRELLA_SALT = 4241
const between = (range: readonly [number, number], unit: number): number => range[0] + (range[1] - range[0]) * unit

function spotsOf(doors: readonly Doorway[], benches: readonly PropPlacement[]): Spot[] {
  const spots: Spot[] = doors.map(({ point, outward, shop }) => ({
    kind: shop ? "shop" : "home",
    x: point.x,
    z: point.z,
    seatX: point.x,
    seatY: 0,
    seatZ: point.z,
    heading: headingOf(-outward.x, -outward.z),
    alongX: 0,
    alongZ: 0
  }))
  for (const bench of benches) {
    spots.push({
      kind: "bench",
      x: bench.x + bench.front.x * 0.8 * bench.scale,
      z: bench.z + bench.front.z * 0.8 * bench.scale,
      seatX: bench.x,
      seatY: bench.y + BENCH_SEAT_METERS * bench.scale - SITTER_DROP_METERS,
      seatZ: bench.z,
      heading: headingOf(bench.front.x, bench.front.z),
      alongX: -bench.front.z * bench.scale,
      alongZ: bench.front.x * bench.scale
    })
  }
  return spots
}

/** Each spot joined to the nearest walkway it can be reached from, found through a grid of the walkways. */
function stopsOnWays(ways: Way[], spots: readonly Spot[]): void {
  const cell = 20
  const grid = new Map<string, number[]>()
  ways.forEach((way, index) => {
    if (way.kind === "crossing") return
    const { xs, zs } = way.track
    const lowX = Math.floor((Math.min(...xs) - WALKING.stopMeters) / cell)
    const highX = Math.floor((Math.max(...xs) + WALKING.stopMeters) / cell)
    const lowZ = Math.floor((Math.min(...zs) - WALKING.stopMeters) / cell)
    const highZ = Math.floor((Math.max(...zs) + WALKING.stopMeters) / cell)
    for (let x = lowX; x <= highX; x++) {
      for (let z = lowZ; z <= highZ; z++) grid.set(`${x},${z}`, [...(grid.get(`${x},${z}`) ?? []), index])
    }
  })
  spots.forEach((spot, index) => {
    let best: { way: number; distance: number; gap: number } | undefined
    for (const wayIndex of grid.get(`${Math.floor(spot.x / cell)},${Math.floor(spot.z / cell)}`) ?? []) {
      const nearest = nearestOnTrack((ways[wayIndex] as Way).track, spot.x, spot.z)
      if (nearest.gap <= WALKING.stopMeters && (best === undefined || nearest.gap < best.gap)) best = { way: wayIndex, ...nearest }
    }
    if (best !== undefined) (ways[best.way] as Way).stops.push({ spot: index, distance: best.distance })
  })
}

/** The people of the town: they fill the walkways near the view as those wake, and keep them as busy as the hour. */
export function createWalkers(
  network: StreetNetwork,
  doors: readonly Doorway[],
  benches: readonly PropPlacement[],
  seed: number,
  random: Random
): Walkers {
  const ways: Way[] = network.walkways.map((walkway) => {
    const junction = walkway.crossing === undefined ? undefined : network.junctions[walkway.crossing.node]
    const group = walkway.crossing === undefined ? -1 : (junction?.groups[walkway.crossing.arm] ?? -1)
    return {
      track: toTrack(walkway.line),
      from: walkway.from,
      to: walkway.to,
      kind: walkway.kind,
      group,
      offset: walkway.crossing === undefined ? 0 : junctionOffset(seed, walkway.crossing.node),
      stops: []
    }
  })
  const spots = spotsOf(doors, benches)
  stopsOnWays(ways, spots)
  const seatTaken = new Uint8Array(spots.length * SEATS_PER_BENCH)
  const waysAt: number[][] = network.points.map(() => [])
  ways.forEach((way, index) => {
    waysAt[way.from]?.push(index)
    if (way.to !== way.from) waysAt[way.to]?.push(index)
  })
  const pieces = cutIntoPieces(
    ways.map(({ track }) => track),
    (index) => ways[index]?.kind !== "crossing"
  )
  const list: Walker[] = Array.from({ length: WALKING.most }, () => ({
    id: 0,
    way: 0,
    backward: false,
    distance: 0,
    next: -1,
    speed: 1,
    pace: 0,
    side: 0,
    look: 0,
    dog: -1,
    mode: "walk",
    timer: 0,
    phase: 0,
    spot: -1,
    seat: -1,
    fromX: 0,
    fromZ: 0,
    toX: 0,
    toZ: 0,
    leg: 0,
    x: 0,
    z: 0,
    heading: 0
  }))
  const firstOnWay = new Int32Array(ways.length)
  const nextOnWay = new Int32Array(WALKING.most)
  const stays = new Uint8Array(WALKING.most)
  const sample = createSample()
  let count = 0
  let arrivals = 0
  let target = 0

  /** Where a walker on a walkway stands, kept to their side of it. */
  const placeOnWay = (walker: Walker, distance: number): void => {
    const way = ways[walker.way] as Way
    sampleTrack(way.track, distance, walker.backward, sample)
    walker.x = sample.x - sample.alongZ * walker.side
    walker.z = sample.z + sample.alongX * walker.side
    walker.heading = headingOf(sample.alongX, sample.alongZ)
  }

  /** A new person on a walkway, made from four numbers in [0, 1): who they are, their pace, their side, and their dog. */
  const add = (
    way: number,
    distance: number,
    backward: boolean,
    who: number,
    pace: number,
    side: number,
    dog: number
  ): Walker | undefined => {
    const walker = list[count]
    if (walker === undefined) return undefined
    count++
    walker.id = ++arrivals
    walker.way = way
    walker.backward = backward
    walker.distance = distance
    walker.next = -1
    walker.look = Math.floor(who * LOOK_COUNT)
    walker.speed = between(WALKING.speed, pace)
    walker.pace = walker.speed
    walker.side = between(WALKING.side, side)
    walker.dog = dog < WALKING.dogChance ? Math.floor((dog / WALKING.dogChance) * DOG_COATS.length) : -1
    walker.mode = "walk"
    walker.timer = 0
    walker.phase = pace * Math.PI * 2
    walker.spot = -1
    walker.seat = -1
    placeOnWay(walker, distance)
    return walker
  }

  const fill = (piece: number, perMeter: number): void => {
    const wakes = pieces.wakes[piece] ?? 0
    const way = pieces.track[piece] ?? 0
    const start = pieces.start[piece] ?? 0
    const length = (pieces.end[piece] ?? 0) - start
    const people = Math.floor(length * perMeter + hashUnit(seed, piece, wakes * 977))
    const trackLength = (ways[way] as Way).track.length
    for (let person = 0; person < people; person++) {
      const unit = (k: number): number => hashUnit(seed + wakes, piece, 1 + person * 8 + k)
      const along = start + length * unit(0)
      const backward = unit(1) < 0.5
      add(way, backward ? trackLength - along : along, backward, unit(2), unit(3), unit(4), unit(5))
    }
  }

  const chooseNext = (current: number, point: number): number => {
    const options = waysAt[point] ?? []
    const others = options.length - (options.includes(current) ? 1 : 0)
    if (others <= 0) return current
    let pick = Math.floor(random.next() * others)
    for (const option of options) {
      if (option === current) continue
      if (pick-- === 0) return option
    }
    return current
  }

  /** Steps onto the next walkway, or turns back at a dead end; false while the lights say wait. */
  const stepOn = (walker: Walker, timeSeconds: number): boolean => {
    const way = ways[walker.way] as Way
    const end = walker.backward ? way.from : way.to
    if (walker.next < 0) walker.next = chooseNext(walker.way, end)
    const next = ways[walker.next] as Way
    if (next.group >= 0 && !mayCross(next.group, timeSeconds, next.offset, next.track.length / walker.speed)) return false
    walker.distance = Math.max(0, walker.distance - way.track.length)
    walker.backward = walker.next === walker.way ? !walker.backward : next.from !== end
    walker.way = walker.next
    walker.next = -1
    return true
  }

  const startLeg = (walker: Walker, toX: number, toZ: number): void => {
    walker.fromX = walker.x
    walker.fromZ = walker.z
    walker.toX = toX
    walker.toZ = toZ
    walker.leg = 0
  }

  /** Walks a straight leg; true on arrival. */
  const walkLeg = (walker: Walker, dtSeconds: number): boolean => {
    const length = Math.hypot(walker.toX - walker.fromX, walker.toZ - walker.fromZ)
    walker.leg += walker.speed * dtSeconds
    walker.phase += (walker.speed * dtSeconds * Math.PI * 2) / WALKING.strideMeters
    const progress = length <= 0 ? 1 : Math.min(1, walker.leg / length)
    walker.x = walker.fromX + (walker.toX - walker.fromX) * progress
    walker.z = walker.fromZ + (walker.toZ - walker.fromZ) * progress
    if (length > 0) walker.heading = headingOf(walker.toX - walker.fromX, walker.toZ - walker.fromZ)
    return progress >= 1
  }

  const freeSeat = (spot: number): number => {
    for (let seat = spot * SEATS_PER_BENCH; seat < (spot + 1) * SEATS_PER_BENCH; seat++) if (seatTaken[seat] === 0) return seat
    return -1
  }

  /** Perhaps turns aside to a door or bench passed on this step. */
  const visit = (walker: Walker, before: number): boolean => {
    if (walker.dog >= 0) return false
    const way = ways[walker.way] as Way
    for (const stop of way.stops) {
      const at = walker.backward ? way.track.length - stop.distance : stop.distance
      if (at <= before || at > walker.distance) continue
      const spot = spots[stop.spot] as Spot
      const chance = spot.kind === "shop" ? WALKING.shopChance : spot.kind === "home" ? WALKING.homeChance : WALKING.benchChance
      if (random.next() >= chance) continue
      const seat = spot.kind === "bench" ? freeSeat(stop.spot) : -1
      if (spot.kind === "bench" && seat < 0) continue
      if (seat >= 0) seatTaken[seat] = 1
      walker.distance = at
      placeOnWay(walker, at)
      walker.mode = "toSpot"
      walker.spot = stop.spot
      walker.seat = seat
      startLeg(walker, spot.x, spot.z)
      return true
    }
    return false
  }

  /** Where a walker stands along their walkway, for those behind them: a little back from the kerb while they wait. */
  const standing = (walker: Walker): number => (walker.mode === "wait" ? waitingDistance(walker) : walker.distance)

  /** A walker's pace this step: their own, or that of someone just ahead of them on their side of the walkway. */
  const paceOf = (walker: Walker): number => {
    let pace = walker.speed
    for (let other = firstOnWay[walker.way] ?? -1; other >= 0; other = nextOnWay[other] ?? -1) {
      const ahead = list[other] as Walker
      if (ahead === walker || ahead.backward !== walker.backward || Math.abs(ahead.side - walker.side) > WALKING.laneMeters) continue
      const gap = standing(ahead) - walker.distance
      if (gap > 0 && gap < WALKING.followMeters) pace = Math.min(pace, ahead.mode === "wait" ? 0 : ahead.pace)
    }
    return pace
  }

  /** Moves one walker on; false once they have gone from the town. */
  const move = (walker: Walker, dtSeconds: number, timeSeconds: number): boolean => {
    const spot = spots[walker.spot]
    switch (walker.mode) {
      case "walk": {
        const before = walker.distance
        walker.pace = paceOf(walker)
        walker.distance += walker.pace * dtSeconds
        walker.phase += (walker.pace * dtSeconds * Math.PI * 2) / WALKING.strideMeters
        if (visit(walker, before)) return true
        for (let steps = 0; steps < 8 && walker.distance >= (ways[walker.way] as Way).track.length; steps++) {
          if (!stepOn(walker, timeSeconds)) {
            walker.mode = "wait"
            walker.distance = (ways[walker.way] as Way).track.length
            walker.phase = 0
            break
          }
        }
        placeOnWay(walker, walker.mode === "wait" ? waitingDistance(walker) : walker.distance)
        return true
      }
      case "wait":
        if (stepOn(walker, timeSeconds)) walker.mode = "walk"
        placeOnWay(walker, walker.mode === "wait" ? waitingDistance(walker) : walker.distance)
        return true
      case "toSpot":
        if (walkLeg(walker, dtSeconds) && spot !== undefined) {
          walker.mode = spot.kind === "bench" ? "sit" : "inside"
          walker.timer = between(spot.kind === "bench" ? WALKING.sitSeconds : WALKING.insideSeconds, random.next())
        }
        return true
      case "inside":
      case "sit":
        walker.timer -= dtSeconds
        if (walker.timer > 0) return true
        if (walker.mode === "inside" && count > target * 1.1) return false
        if (walker.seat >= 0) seatTaken[walker.seat] = 0
        walker.seat = -1
        walker.mode = "fromSpot"
        // Back the way they came, to their side of the walkway.
        placeOnWay(walker, walker.distance)
        walker.toX = walker.x
        walker.toZ = walker.z
        walker.fromX = walker.x = spot?.x ?? walker.x
        walker.fromZ = walker.z = spot?.z ?? walker.z
        walker.leg = 0
        return true
      case "fromSpot":
        if (walkLeg(walker, dtSeconds)) {
          walker.mode = "walk"
          walker.spot = -1
          if (random.next() < 0.5) {
            walker.backward = !walker.backward
            walker.distance = (ways[walker.way] as Way).track.length - walker.distance
          }
          placeOnWay(walker, walker.distance)
        }
        return true
    }
  }

  /** People waiting at a crossing stand a little apart, not on one spot. */
  const waitingDistance = (walker: Walker): number => Math.max(0, walker.distance - 0.3 - (walker.look % 3) * 0.5)

  /** A new person comes into the live region: walking in from beyond the view, or out of a door within it. */
  const topUp = (live: Region, view: Region): void => {
    if (pieces.awakeCount === 0) return
    const piece = pieces.awakeList[Math.floor(random.next() * pieces.awakeCount)] ?? 0
    const way = pieces.track[piece] ?? 0
    const start = pieces.start[piece] ?? 0
    const end = pieces.end[piece] ?? 0
    const along = start + (end - start) * random.next()
    sampleTrack((ways[way] as Way).track, along, false, sample)
    if (!inRegion(live, sample.x, sample.z)) return
    if (!inRegion(view, sample.x, sample.z)) {
      const backward = random.next() < 0.5
      add(
        way,
        backward ? (ways[way] as Way).track.length - along : along,
        backward,
        random.next(),
        random.next(),
        random.next(),
        random.next()
      )
      return
    }
    let stop: Stop | undefined
    for (const candidate of (ways[way] as Way).stops) {
      if (spots[candidate.spot]?.kind !== "bench" && candidate.distance >= start && candidate.distance < end) stop = candidate
    }
    const spot = stop === undefined ? undefined : spots[stop.spot]
    if (stop === undefined || spot === undefined || !inRegion(live, spot.x, spot.z)) return
    const walker = add(way, stop.distance, false, random.next(), random.next(), random.next(), random.next())
    if (walker === undefined) return
    walker.dog = -1
    walker.mode = "inside"
    walker.spot = stop.spot
    walker.timer = random.next() * 2
    walker.x = spot.x
    walker.z = spot.z
  }

  return {
    list,
    ways,
    get count() {
      return count
    },
    update(dtSeconds, timeSeconds, live, view, busyness) {
      refreshPieces(pieces, live)
      const wanted = pieces.awakeMeters * WALKING.perMeter * busyness
      target = Math.min(WALKING.most * 0.95, wanted)
      const perMeter = wanted > 0 ? (WALKING.perMeter * busyness * target) / wanted : 0
      for (let index = 0; index < pieces.wokenCount; index++) fill(pieces.wokenList[index] ?? 0, perMeter)
      firstOnWay.fill(-1)
      for (let index = 0; index < count; index++) {
        const walker = list[index] as Walker
        if (walker.mode !== "walk" && walker.mode !== "wait") continue
        nextOnWay[index] = firstOnWay[walker.way] ?? -1
        firstOnWay[walker.way] = index
      }
      // Everyone moves first, then those who have left are let go, so no one is moved twice or skipped.
      for (let index = 0; index < count; index++) {
        const walker = list[index] as Walker
        stays[index] = move(walker, dtSeconds, timeSeconds) && inRegion(live, walker.x, walker.z) ? 1 : 0
      }
      let kept = 0
      for (let index = 0; index < count; index++) {
        const walker = list[index] as Walker
        if (stays[index] === 0) {
          if (walker.seat >= 0) seatTaken[walker.seat] = 0
          continue
        }
        list[index] = list[kept] as Walker
        list[kept] = walker
        kept++
      }
      count = kept
      if (dtSeconds > 0 && count < target) topUp(live, view)
    },
    draw(buffer, umbrellas) {
      const shelter = (figure: { x: number; y: number; z: number; heading: number }, look: number): boolean => {
        if (hashUnit(look, UMBRELLA_SALT) >= umbrellas) return true
        const umbrella = addFigure(buffer, "umbrella", figure.x, figure.y, figure.z, figure.heading)
        if (umbrella === undefined) return false
        umbrella.tint = UMBRELLAS[look % UMBRELLAS.length] ?? "trimDark"
        return true
      }
      for (let index = 0; index < count; index++) {
        const walker = list[index] as Walker
        if (walker.mode === "inside") continue
        const spot = spots[walker.spot]
        if (walker.mode === "sit" && spot !== undefined) {
          const shift = (walker.seat % SEATS_PER_BENCH) - 0.5
          const sitter = addFigure(
            buffer,
            "sitter",
            spot.seatX + spot.alongX * shift * 0.9,
            spot.seatY,
            spot.seatZ + spot.alongZ * shift * 0.9,
            spot.heading
          )
          if (sitter === undefined) return
          sitter.variant = walker.look % 4
          sitter.look = walker.look
          if (!shelter(sitter, walker.look)) return
          continue
        }
        const figure = addFigure(buffer, "walker", walker.x, WALKING.groundMeters, walker.z, walker.heading)
        if (figure === undefined) return
        figure.variant = walker.look % 4
        figure.look = walker.look
        figure.phase = walker.phase
        if (!shelter(figure, walker.look)) return
        if (walker.dog < 0 || (walker.mode !== "walk" && walker.mode !== "wait")) continue
        const alongX = Math.sin(walker.heading)
        const alongZ = Math.cos(walker.heading)
        const dog = addFigure(
          buffer,
          "dog",
          walker.x - alongZ * 0.9 - alongX * 0.3,
          WALKING.groundMeters,
          walker.z + alongX * 0.9 - alongZ * 0.3,
          walker.heading
        )
        if (dog === undefined) return
        dog.phase = walker.phase * 1.7
        dog.tint = DOG_COATS[walker.dog] ?? "wood"
      }
    }
  }
}

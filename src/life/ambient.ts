import { CAT_COATS } from "../art/figures"
import type { ToneName } from "../art/tones"
import type { TownPlan } from "../decor/plan"
import { addFigure, type FigureBuffer } from "./figure"
import { hashUnit } from "./hash"
import { inRegion, type Region } from "./region"
import { junctionOffset, lightAt } from "./signals"
import { headingOf } from "./track"

/** The small things that make a street feel lived in, each a function of the time alone, in metres and seconds. */
const AMBIENT = {
  ventSteamChance: 0.15,
  /** Of the lanes, for steam rising out of the road. */
  streetSteamChance: 0.04,
  catChance: 0.18,
  /** Of the points where park paths meet or end. */
  flockChance: 0.35,
  puffs: 4,
  puffSeconds: 4,
  flockSeconds: 45,
  flightSeconds: 7,
  balloonSeconds: 900,
  balloonMeters: 50,
  /** Smaller than life, so it reads as far up rather than as something standing in the park. */
  balloonScale: 0.6,
  // How far the balloon and the plane fly either side of where they pass over the opening view.
  skySpanMeters: 1600,
  planeSeconds: 240,
  planeMeters: 150,
  planeSpeed: 70
} as const

/**
 * Where and when the balloon and the plane pass over the opening view: something high up is drawn far above its spot on
 * the ground, so they cross the ground south of the arch. The balloon drifts along the screen, the plane flies north.
 */
const BALLOON_PASS = { x: 17, z: 59, seconds: 30, alongX: 0.96, alongZ: -0.28 } as const
const PLANE_PASS = { x: 70, z: 242, seconds: 90 } as const

/** The height of each lamp's foot in a set of lights, from the ground: red at the top, green at the bottom of its housing. */
const LAMP_METERS = { red: 3.26, amber: 2.94, green: 2.62 } as const
const LAMP_TONES: Readonly<Record<keyof typeof LAMP_METERS, ToneName>> = { red: "lightRed", amber: "lightAmber", green: "lightGreen" }

interface Lamp {
  x: number
  z: number
  heading: number
  group: number
  offset: number
}

interface Anchor {
  x: number
  y: number
  z: number
  heading: number
  scale: number
  /** A number in [0, 1) of its own, to set it apart from the rest. */
  own: number
  tint: ToneName
}

export interface Ambient {
  draw(buffer: FigureBuffer, timeSeconds: number, live: Region): void
}

const fraction = (value: number): number => value - Math.floor(value)

export function createAmbient(plan: TownPlan, seed: number): Ambient {
  const { network } = plan
  const lamps: Lamp[] = network.heads.map((head) => ({
    x: head.point.x,
    z: head.point.z,
    heading: headingOf(head.facing.x, head.facing.z),
    group: network.junctions[head.node]?.groups[head.arm] ?? 0,
    offset: junctionOffset(seed, head.node)
  }))
  const anchor = (x: number, y: number, z: number, heading: number, own: number, tint: ToneName = "trim", scale = 1): Anchor => ({
    x,
    y,
    z,
    heading,
    scale,
    own,
    tint
  })
  const steam: Anchor[] = [
    ...plan.vents.flatMap((vent, index) => {
      const own = hashUnit(seed, index, 11)
      return own < AMBIENT.ventSteamChance ? [anchor(vent.x, vent.y + 0.85 * vent.scale, vent.z, 0, own / AMBIENT.ventSteamChance)] : []
    }),
    ...network.lanes.flatMap((lane, index) => {
      const own = hashUnit(seed, index, 13)
      const middle = lane.line[Math.floor(lane.line.length / 2)]
      if (own >= AMBIENT.streetSteamChance || lane.length < 20 || middle === undefined) return []
      return [anchor(middle.x, 0.06, middle.z, 0, own / AMBIENT.streetSteamChance)]
    })
  ]
  const flags = plan.flags.map(({ base, outward, height, tone }, index) =>
    anchor(base.x, height, base.z, headingOf(outward.x, outward.z), hashUnit(seed, index, 17), tone)
  )
  const laundry = plan.laundry.map(({ x, y, z, front, scale }, index) =>
    anchor(x, y, z, headingOf(front.x, front.z), hashUnit(seed, index, 19), "trim", scale)
  )
  const cats = plan.stoops.flatMap(({ point, height, outward }, index) => {
    const own = hashUnit(seed, index, 23)
    if (own >= AMBIENT.catChance) return []
    const coat = CAT_COATS[Math.floor((own / AMBIENT.catChance) * CAT_COATS.length)] ?? "trimDark"
    return [anchor(point.x, height, point.z, headingOf(outward.x, outward.z), own / AMBIENT.catChance, coat)]
  })
  const pathPoints = new Set(network.walkways.flatMap((way) => (way.kind === "path" ? [way.from, way.to] : [])))
  const flocks = [...pathPoints].flatMap((point) => {
    const own = hashUnit(seed, point, 29)
    const at = network.points[point]
    return own < AMBIENT.flockChance && at !== undefined ? [anchor(at.x, 0.05, at.z, 0, own / AMBIENT.flockChance)] : []
  })

  const drawLamps = (buffer: FigureBuffer, timeSeconds: number, live: Region): void => {
    for (const lamp of lamps) {
      if (!inRegion(live, lamp.x, lamp.z)) continue
      const light = lightAt(lamp.group, timeSeconds, lamp.offset)
      const figure = addFigure(buffer, "lamp", lamp.x, LAMP_METERS[light], lamp.z, lamp.heading)
      if (figure !== undefined) figure.tint = LAMP_TONES[light]
    }
  }

  /** Puffs rise, swell and shrink away, one after another, drifting with the wind. */
  const drawSteam = (buffer: FigureBuffer, timeSeconds: number, live: Region): void => {
    for (const source of steam) {
      if (!inRegion(live, source.x, source.z)) continue
      for (let puff = 0; puff < AMBIENT.puffs; puff++) {
        const age = fraction(timeSeconds / AMBIENT.puffSeconds + puff / AMBIENT.puffs + source.own)
        const figure = addFigure(buffer, "puff", source.x + age * 2, source.y + age * 3, source.z - age * 0.6, source.own * 6)
        if (figure === undefined) return
        figure.scale = Math.sin(Math.PI * age) * (0.3 + age * 0.5)
      }
    }
  }

  const drawSwaying = (
    buffer: FigureBuffer,
    kind: "flag" | "laundry" | "cat",
    anchors: readonly Anchor[],
    rate: number,
    timeSeconds: number,
    live: Region
  ): void => {
    for (const thing of anchors) {
      if (!inRegion(live, thing.x, thing.z)) continue
      const figure = addFigure(buffer, kind, thing.x, thing.y, thing.z, thing.heading)
      if (figure === undefined) return
      figure.phase = timeSeconds * rate + thing.own * Math.PI * 2
      figure.scale = thing.scale
      figure.tint = thing.tint
    }
  }

  /** Pigeons peck about a spot in the park, and now and then the whole flock takes a turn in the air. */
  const drawFlocks = (buffer: FigureBuffer, timeSeconds: number, live: Region): void => {
    for (const flock of flocks) {
      if (!inRegion(live, flock.x, flock.z)) continue
      const cycle = fraction(timeSeconds / AMBIENT.flockSeconds + flock.own) * AMBIENT.flockSeconds
      const flight = cycle < AMBIENT.flightSeconds ? cycle / AMBIENT.flightSeconds : -1
      const birds = 3 + Math.floor(flock.own * 4)
      for (let bird = 0; bird < birds; bird++) {
        const angle = flock.own * 40 + bird * 2.1
        const radius = 0.8 + ((bird * 0.37) % 1.4)
        const wander = timeSeconds * 0.15 + bird
        const x = flock.x + Math.cos(angle) * radius + Math.sin(wander) * 0.4
        const z = flock.z + Math.sin(angle) * radius + Math.cos(wander * 0.8) * 0.4
        if (flight < 0) {
          const pigeon = addFigure(buffer, "pigeon", x, flock.y, z, angle + Math.sin(wander) * 1.5)
          if (pigeon === undefined) return
          pigeon.phase = timeSeconds * (3 + bird * 0.4) + bird
          continue
        }
        const turn = flight * Math.PI * 2
        const loop = 9 + bird * 0.6
        const flyer = addFigure(
          buffer,
          "flyingPigeon",
          x + (Math.cos(angle + turn) - Math.cos(angle)) * loop,
          flock.y + Math.sin(Math.PI * flight) * (7 + bird * 0.5),
          z + (Math.sin(angle + turn) - Math.sin(angle)) * loop,
          angle + turn + Math.PI
        )
        if (flyer === undefined) return
        flyer.phase = timeSeconds * 18 + bird
      }
    }
  }

  /** A balloon drifts across the whole map every quarter of an hour; a plane goes over every four minutes. */
  const drawSky = (buffer: FigureBuffer, timeSeconds: number): void => {
    const drift = (fraction((timeSeconds - BALLOON_PASS.seconds) / AMBIENT.balloonSeconds + 0.5) - 0.5) * AMBIENT.skySpanMeters
    const balloon = addFigure(
      buffer,
      "balloon",
      BALLOON_PASS.x + BALLOON_PASS.alongX * drift,
      AMBIENT.balloonMeters + Math.sin(timeSeconds * 0.3) * 1.5,
      BALLOON_PASS.z + BALLOON_PASS.alongZ * drift,
      0.4
    )
    if (balloon === undefined) return
    balloon.scale = AMBIENT.balloonScale
    const flown =
      (fraction((timeSeconds - PLANE_PASS.seconds) / AMBIENT.planeSeconds + 0.5) - 0.5) * AMBIENT.planeSeconds * AMBIENT.planeSpeed
    if (Math.abs(flown) > AMBIENT.skySpanMeters) return
    addFigure(buffer, "plane", PLANE_PASS.x, AMBIENT.planeMeters, PLANE_PASS.z - flown, Math.PI)
  }

  return {
    draw(buffer, timeSeconds, live) {
      drawLamps(buffer, timeSeconds, live)
      drawSteam(buffer, timeSeconds, live)
      drawSwaying(buffer, "flag", flags, 3, timeSeconds, live)
      drawSwaying(buffer, "laundry", laundry, 1.7, timeSeconds, live)
      drawSwaying(buffer, "cat", cats, 0.9, timeSeconds, live)
      drawFlocks(buffer, timeSeconds, live)
      drawSky(buffer, timeSeconds)
    }
  }
}

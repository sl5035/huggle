import type { ModelName } from "../art/models"
import type { ToneName } from "../art/tones"
import type { GroundPoint } from "../geo/projection"
import type { Random } from "../platform/random"
import { distanceToRings, extentOf, onWall, pointInRings } from "./ground"
import type { Doorway, PropPlacement, Stoop, WallBlock, WallFrame } from "./plan"

// Tall buildings are squashed more than short ones: charm over accuracy, and towers stop hiding the streets.
const SQUASH_METERS = 22
const METERS_PER_FLOOR = 3.3
const PARAPET_METERS = 0.5
/** Upper storeys are never drawn shorter than this; a squashed tower shows fewer, taller storeys instead. */
const MIN_STOREY_METERS = 1.7
const STOOP_STEPS = 4
const STOOP_STEP_METERS = 0.45

/** How tall a building is drawn: close to true when low, much shorter when tall. */
export function squashedHeight(heightMeters: number): number {
  return SQUASH_METERS * Math.log1p(heightMeters / SQUASH_METERS)
}

export type FacadeStyle = "brownstone" | "walkUp" | "castIron" | "modern"

/** A facade style from age and height, with a roll in [0, 1) to vary neighbours of the same age. */
export function facadeStyle(heightMeters: number, yearBuilt: number | undefined, roll: number): FacadeStyle {
  const year = yearBuilt ?? 1910
  if (year >= 1950 || heightMeters > 45) return "modern"
  if (year < 1900 && heightMeters <= 17) return roll < 0.7 ? "brownstone" : "walkUp"
  if (year < 1915 && heightMeters > 22) return roll < 0.55 ? "castIron" : "walkUp"
  return roll < 0.8 ? "walkUp" : "castIron"
}

interface StyleRules {
  walls: readonly ToneName[]
  cornices: readonly ToneName[]
  bayMeters: number
  windowShare: number
  windowTall: readonly [number, number]
  sills: boolean
}

const STYLE_RULES: Readonly<Record<FacadeStyle, StyleRules>> = {
  brownstone: {
    walls: ["wallBrownstone", "wallBrownstone", "wallBrick", "wallBrick", "wallDeepBrick", "wallSalmon", "wallPink", "wallMint"],
    cornices: ["trimDark", "wood", "trim"],
    bayMeters: 2.3,
    windowShare: 0.46,
    windowTall: [0.26, 0.86],
    sills: true
  },
  walkUp: {
    walls: ["wallBrick", "wallDeepBrick", "wallSalmon", "wallBuff", "wallBrick", "wallCream"],
    cornices: ["trim", "wallStone", "trimDark"],
    bayMeters: 2.4,
    windowShare: 0.44,
    windowTall: [0.28, 0.84],
    sills: true
  },
  castIron: {
    walls: ["wallCream", "wallStone", "wallBuff", "wallMint"],
    cornices: ["trim", "trimDark"],
    bayMeters: 2.8,
    windowShare: 0.62,
    windowTall: [0.18, 0.88],
    sills: true
  },
  modern: {
    walls: ["wallModern", "wallStone", "wallBuff", "wallCream"],
    cornices: [],
    bayMeters: 2.1,
    windowShare: 0.8,
    windowTall: [0.22, 0.86],
    sills: false
  }
}

function pick<T>(choices: readonly T[], random: Random): T | undefined {
  return choices[Math.floor(random.next() * choices.length)]
}

/** The colours one building is drawn in, chosen once so every wall of it agrees. */
export interface FacadeLook {
  style: FacadeStyle
  wall: ToneName
  trim: ToneName
  cornice: ToneName | undefined
  roof: ToneName
}

export function facadeLook(style: FacadeStyle, random: Random): FacadeLook {
  const rules = STYLE_RULES[style]
  const wall = pick(rules.walls, random) ?? "wallBrick"
  const light = wall === "wallCream" || wall === "wallStone" || wall === "wallBuff"
  return {
    style,
    wall,
    trim: light ? "trimDark" : "trim",
    cornice: pick(rules.cornices, random),
    roof: random.next() < 0.75 ? "roof" : "roofWarm"
  }
}

/** Where the floors of a building are drawn: the ground floor's top, and the storeys stacked above it. */
export interface Storeys {
  groundTop: number
  upperHeight: number
  upperCount: number
}

export function storeysOf(drawnHeight: number, floors: number, groundTop: number): Storeys {
  const room = drawnHeight - groundTop - PARAPET_METERS
  const count = Math.min(floors - 1, Math.floor(room / MIN_STOREY_METERS))
  if (count <= 0) return { groundTop: Math.min(groundTop, drawnHeight - 0.3), upperHeight: 0, upperCount: 0 }
  return { groundTop, upperHeight: room / count, upperCount: count }
}

/** The number of real floors: the map's own count when it has one, or one for every 3.3 m. */
export function floorsOf(heightMeters: number, levels: string | undefined): number {
  const counted = Number.parseInt(levels ?? "", 10)
  return Number.isFinite(counted) && counted > 0 ? counted : Math.max(1, Math.round(heightMeters / METERS_PER_FLOOR))
}

/** How a wall meets the street: a front gets a door, a cornice and its ironwork; a back or side gets only windows. */
export interface WallUse {
  frame: WallFrame
  isFront: boolean
  /** Stretches of the ground floor that shopfronts have taken. */
  taken: readonly (readonly [number, number])[]
}

export interface FacadeParts {
  blocks: WallBlock[]
  props: PropPlacement[]
  doors: Doorway[]
  stoops: Stoop[]
}

function prop(model: ModelName, point: GroundPoint, y: number, front: GroundPoint, scale = 1): PropPlacement {
  return { model, x: point.x, y, z: point.z, front, scale }
}

function addWindow(
  blocks: WallBlock[],
  frame: WallFrame,
  centre: number,
  width: number,
  bottom: number,
  top: number,
  look: FacadeLook
): void {
  const half = width / 2
  const frameTone = look.style === "modern" ? "trimDark" : look.trim
  blocks.push({
    frame,
    along: [centre - half - 0.12, centre + half + 0.12],
    height: [bottom - 0.12, top + 0.12],
    out: [0.02, 0.02],
    tone: frameTone
  })
  blocks.push({ frame, along: [centre - half, centre + half], height: [bottom, top], out: [0.04, 0.04], tone: "glass" })
  if (STYLE_RULES[look.style].sills) {
    blocks.push({
      frame,
      along: [centre - half - 0.2, centre + half + 0.2],
      height: [bottom - 0.24, bottom - 0.1],
      out: [0, 0.16],
      tone: look.trim
    })
  }
}

function overlaps(start: number, end: number, taken: readonly (readonly [number, number])[]): boolean {
  return taken.some(([from, to]) => start < to && end > from)
}

/** A fire escape across two bays: a landing under each storey's windows, railings, and stairs zig-zagging between them. */
function addFireEscape(blocks: WallBlock[], frame: WallFrame, centre: number, span: number, storeys: Storeys): void {
  const start = centre - span / 2
  const end = centre + span / 2
  for (let storey = 0; storey < storeys.upperCount; storey++) {
    const floor = storeys.groundTop + storey * storeys.upperHeight + 0.22 * storeys.upperHeight
    blocks.push({ frame, along: [start, end], height: [floor - 0.1, floor], out: [0.05, 1.05], tone: "iron" })
    blocks.push({ frame, along: [start, end], height: [floor + 0.8, floor + 0.9], out: [0.97, 1.05], tone: "iron" })
    for (const post of [start, end - 0.08]) {
      blocks.push({ frame, along: [post, post + 0.08], height: [floor, floor + 0.8], out: [0.97, 1.05], tone: "iron" })
    }
    if (storey === storeys.upperCount - 1) continue
    const steps = 5
    const rise = storeys.upperHeight / steps
    const run = (span - 0.8) / steps
    for (let step = 0; step < steps; step++) {
      const reversed = storey % 2 === 1
      const from = reversed ? end - 0.4 - (step + 1) * run : start + 0.4 + step * run
      const height = floor + (step + 1) * rise
      blocks.push({ frame, along: [from, from + run], height: [height - 0.08, height], out: [0.3, 0.75], tone: "iron" })
    }
  }
}

/** A stoop up to a raised front door: stone steps, with a low wall either side. */
function addStoop(blocks: WallBlock[], frame: WallFrame, centre: number, doorBottom: number, tone: ToneName): void {
  for (let step = 0; step < STOOP_STEPS; step++) {
    blocks.push({
      frame,
      along: [centre - 0.75, centre + 0.75],
      height: [0, doorBottom * ((STOOP_STEPS - step) / STOOP_STEPS)],
      out: [step * STOOP_STEP_METERS, (step + 1) * STOOP_STEP_METERS],
      tone
    })
  }
  for (const side of [centre - 0.9, centre + 0.75]) {
    blocks.push({
      frame,
      along: [side, side + 0.15],
      height: [0, doorBottom + 0.5],
      out: [0, STOOP_STEPS * STOOP_STEP_METERS],
      tone: "iron"
    })
  }
}

/** Windows, doors, trim and wall clutter for one wall of a building, as wide as the wall and as tall as the building. */
export function facadeParts(use: WallUse, look: FacadeLook, storeys: Storeys, drawnHeight: number, random: Random): FacadeParts {
  const { frame, isFront, taken } = use
  const rules = STYLE_RULES[look.style]
  const blocks: WallBlock[] = []
  const props: PropPlacement[] = []
  const doors: Doorway[] = []
  const stoops: Stoop[] = []
  if (frame.length < 1.6) return { blocks, props, doors, stoops }
  const bays = Math.max(1, Math.floor(frame.length / rules.bayMeters))
  const bayWidth = frame.length / bays
  const windowWidth = Math.min(bayWidth * rules.windowShare, 1.6)
  const [lowShare, highShare] = rules.windowTall

  for (let storey = 0; storey < storeys.upperCount; storey++) {
    const floor = storeys.groundTop + storey * storeys.upperHeight
    const bottom = floor + lowShare * storeys.upperHeight
    const top = floor + highShare * storeys.upperHeight
    for (let bay = 0; bay < bays; bay++) {
      const centre = (bay + 0.5) * bayWidth
      addWindow(blocks, frame, centre, windowWidth, bottom, top, look)
      const roll = random.next()
      const sill = onWall(frame, centre)
      if (look.style !== "brownstone" && roll < 0.12) {
        props.push(prop("acUnit", sill, bottom + 0.02, frame.outward))
      } else if ((look.style === "brownstone" || look.style === "walkUp") && roll > 0.8) {
        props.push(prop("flowerBox", sill, bottom - 0.5, frame.outward, Math.min(1.2, windowWidth + 0.3)))
      }
    }
  }

  // The ground floor: a door in a front wall, windows in every bay no shopfront has taken.
  const doorBay = isFront ? Math.floor(bays / 2) : -1
  const stoop = look.style === "brownstone" && storeys.upperCount > 0
  for (let bay = 0; bay < bays; bay++) {
    const centre = (bay + 0.5) * bayWidth
    if (overlaps(centre - bayWidth / 2, centre + bayWidth / 2, taken)) continue
    if (bay === doorBay) {
      const doorBottom = stoop ? Math.min(1.2, storeys.groundTop * 0.3) : 0
      const doorTop = Math.min(doorBottom + 2.7, storeys.groundTop - 0.25)
      blocks.push({ frame, along: [centre - 0.7, centre + 0.7], height: [doorBottom, doorTop + 0.15], out: [0.02, 0.02], tone: look.trim })
      blocks.push({ frame, along: [centre - 0.55, centre + 0.55], height: [doorBottom, doorTop], out: [0.04, 0.04], tone: "door" })
      if (stoop) {
        addStoop(blocks, frame, centre, doorBottom, look.wall === "wallBrownstone" ? "wallBrownstone" : "wallStone")
        stoops.push({ point: onWall(frame, centre, 0.25), height: doorBottom, outward: frame.outward })
      }
      doors.push({ point: onWall(frame, centre, stoop ? STOOP_STEPS * STOOP_STEP_METERS + 0.5 : 0.6), outward: frame.outward, shop: false })
    } else if (storeys.groundTop > 2.4) {
      addWindow(blocks, frame, centre, windowWidth, 1.0, storeys.groundTop - 0.6, look)
    }
  }

  if (isFront && look.cornice !== undefined) {
    blocks.push({ frame, along: [0, frame.length], height: [drawnHeight - 0.6, drawnHeight - 0.05], out: [0, 0.34], tone: look.cornice })
    if (look.style === "castIron" && storeys.upperCount > 0) {
      blocks.push({
        frame,
        along: [0, frame.length],
        height: [storeys.groundTop - 0.18, storeys.groundTop + 0.06],
        out: [0, 0.16],
        tone: look.trim
      })
    }
  }
  if (isFront && look.style === "walkUp" && storeys.upperCount >= 3 && frame.length >= 6 && random.next() < 0.65) {
    addFireEscape(blocks, frame, frame.length / 2, Math.min(frame.length - 1, 2 * bayWidth), storeys)
  }
  return { blocks, props, doors, stoops }
}

/** A point on a roof at least margin metres from its edges, or undefined if a few tries find none. */
function roofSpot(
  rings: readonly (readonly GroundPoint[])[],
  margin: number,
  taken: readonly GroundPoint[],
  random: Random
): GroundPoint | undefined {
  const outer = rings[0]
  if (outer === undefined) return undefined
  const { min, max } = extentOf(outer)
  for (let attempt = 0; attempt < 24; attempt++) {
    const point = { x: min.x + random.next() * (max.x - min.x), z: min.z + random.next() * (max.z - min.z) }
    if (!pointInRings(point, rings) || distanceToRings(point, rings) < margin) continue
    if (taken.some((other) => Math.hypot(other.x - point.x, other.z - point.z) < margin * 2)) continue
    return point
  }
  return undefined
}

/**
 * What lives on a roof: water towers on the old walk-ups, stair bulkheads, chimneys, vents and the odd garden.
 * Each faces one of the four ways the building's front can be turned, so it sits square on the roof.
 */
export function roofProps(
  rings: readonly (readonly GroundPoint[])[],
  height: number,
  style: FacadeStyle,
  floors: number,
  roofArea: number,
  front: GroundPoint,
  random: Random
): PropPlacement[] {
  const wanted: { model: ModelName; margin: number }[] = []
  if ((style === "walkUp" || style === "castIron") && height >= 9 && roofArea >= 70 && random.next() < 0.5) {
    wanted.push({ model: "waterTower", margin: 2.0 })
  }
  if (floors >= 4 && roofArea >= 40 && random.next() < 0.6) wanted.push({ model: "bulkhead", margin: 1.8 })
  if (roofArea >= 45 && random.next() < 0.12) wanted.push({ model: "roofGarden", margin: 2.4 })
  if ((style === "walkUp" || style === "brownstone") && roofArea >= 50 && random.next() < 0.2)
    wanted.push({ model: "laundryLine", margin: 2.2 })
  if (style === "brownstone") {
    wanted.push({ model: "chimney", margin: 0.6 })
    if (random.next() < 0.5) wanted.push({ model: "chimney", margin: 0.6 })
  } else {
    const vents = style === "modern" ? 3 : 1
    for (let vent = 0; vent < vents; vent++) wanted.push({ model: "roofVent", margin: 0.8 })
  }
  const props: PropPlacement[] = []
  const taken: GroundPoint[] = []
  for (const { model, margin } of wanted) {
    const spot = roofSpot(rings, margin, taken, random)
    if (spot === undefined) continue
    taken.push(spot)
    const turns = [front, { x: -front.z, z: front.x }, { x: -front.x, z: -front.z }, { x: front.z, z: -front.x }]
    props.push(prop(model, spot, height, turns[Math.floor(random.next() * 4)] ?? front))
  }
  return props
}

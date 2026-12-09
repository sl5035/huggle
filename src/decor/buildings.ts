import { LIGHT_LOOKS, neonLight } from "../art/lights"
import type { ModelName } from "../art/models"
import type { NeonTone, ToneName } from "../art/tones"
import type { PlaceRegion } from "../geo/places"
import type { GroundPoint } from "../geo/projection"
import type { Random } from "../platform/random"
import { distanceToRings, extentOf, onWall, pointInRings } from "./ground"
import { wallLight } from "./lights"
import type { Doorway, LightPlan, PropPlacement, Stoop, WallBlock, WallFrame } from "./plan"

// Tall buildings are squashed more than short ones: charm over accuracy, and towers stop hiding the streets.
const SQUASH_METERS = 22
const METERS_PER_FLOOR = 3.3
const PARAPET_METERS = 0.5
/** Upper storeys are never drawn shorter than this; a squashed tower shows fewer, taller storeys instead. */
const MIN_STOREY_METERS = 1.7
const STOOP_STEPS = 4
const STOOP_STEP_METERS = 0.45
/** Most front doors have a lamp over them: a box this far above the door, lighting the step from this far out. */
const DOOR_LAMP = { share: 0.8, above: 0.3, tall: 0.25, halfWidth: 0.14, out: 0.24, lightOut: 0.8 }

/** How tall a building is drawn: close to true when low, much shorter when tall. */
export function squashedHeight(heightMeters: number): number {
  return SQUASH_METERS * Math.log1p(heightMeters / SQUASH_METERS)
}

/**
 * New York's brownstones, walk-ups and cast-iron fronts; Japan's houses, flats and shop buildings; West Africa's
 * bungalows and storey buildings.
 */
export type FacadeStyle = "brownstone" | "walkUp" | "castIron" | "modern" | "house" | "mansion" | "shophouse" | "bungalow" | "storey"

/** What a building's style is chosen from. */
export interface BuildingFacts {
  heightMeters: number
  yearBuilt: number | undefined
  floors: number
  floorSquareMeters: number
  /** OpenStreetMap's building tag, such as house or apartments. */
  kind: string | undefined
  hasShop: boolean
}

/** A facade style for the region from a building's age, height, size and use, with a roll in [0, 1) to vary neighbours alike. */
export function facadeStyle(region: PlaceRegion, facts: BuildingFacts, roll: number): FacadeStyle {
  if (region === "japan") return japaneseStyle(facts, roll)
  if (region === "westAfrica") return facts.floors >= 6 ? "modern" : facts.floors <= 1 ? "bungalow" : "storey"
  const year = facts.yearBuilt ?? 1910
  if (year >= 1950 || facts.heightMeters > 45) return "modern"
  if (year < 1900 && facts.heightMeters <= 17) return roll < 0.7 ? "brownstone" : "walkUp"
  if (year < 1915 && facts.heightMeters > 22) return roll < 0.55 ? "castIron" : "walkUp"
  return roll < 0.8 ? "walkUp" : "castIron"
}

function japaneseStyle({ heightMeters, floors, floorSquareMeters, kind, hasShop }: BuildingFacts, roll: number): FacadeStyle {
  if (floors >= 8 || heightMeters > 25) return "modern"
  if (hasShop || kind === "retail" || kind === "commercial") return "shophouse"
  if (kind === "apartments" || floors >= 4) return "mansion"
  if (floorSquareMeters <= 200) return "house"
  return roll < 0.5 ? "mansion" : "shophouse"
}

/**
 * Where a style puts balconies on its fronts: none, a full-width one on every upper floor, one over the middle bays, or
 * one on the first floor up.
 */
type Balconies = "none" | "everyFloor" | "middleBays" | "firstFloor"

interface StyleRules {
  walls: readonly ToneName[]
  cornices: readonly ToneName[]
  bayMeters: number
  windowShare: number
  windowTall: readonly [number, number]
  sills: boolean
  balconies: Balconies
  /** Iron bars over every window. */
  grilles: boolean
  /** A sign board standing out from the front, lettered top to bottom. */
  projectingSign: boolean
  /** The colours of a pitched roof, where the building is low and its outline nearly a rectangle, and how often it is hipped. */
  pitched: { tones: readonly ToneName[]; hipShare: number } | undefined
  /** The colours of a flat roof: tar and gravel, clay tile, silver paint, moss. */
  roofs: readonly ToneName[]
}

const TAR_ROOFS: readonly ToneName[] = [
  "roof",
  "roof",
  "roof",
  "roofWarm",
  "roofWarm",
  "roofClay",
  "roofSilver",
  "roofSilver",
  "roofMoss",
  "roof"
]
const CONCRETE_ROOFS: readonly ToneName[] = ["roof", "roof", "roofSilver", "roofSilver", "roofMoss", "roofWarm"]
const NEW_YORK = { balconies: "none", grilles: false, projectingSign: false, pitched: undefined, roofs: TAR_ROOFS } as const
const PASTEL_WALLS: readonly ToneName[] = ["wallCream", "wallMint", "wallPink", "wallLemon", "wallSalmon", "wallModern", "wallBuff"]
const TIN_ROOFS: readonly ToneName[] = ["roofTinRust", "roofTinRust", "roofTinRed", "roofTinBlue", "metal"]

const STYLE_RULES: Readonly<Record<FacadeStyle, StyleRules>> = {
  brownstone: {
    walls: ["wallBrownstone", "wallBrownstone", "wallBrick", "wallBrick", "wallDeepBrick", "wallSalmon", "wallPink", "wallMint"],
    cornices: ["trimDark", "wood", "trim"],
    bayMeters: 2.3,
    windowShare: 0.46,
    windowTall: [0.26, 0.86],
    sills: true,
    ...NEW_YORK
  },
  walkUp: {
    walls: ["wallBrick", "wallDeepBrick", "wallSalmon", "wallBuff", "wallBrick", "wallCream"],
    cornices: ["trim", "wallStone", "trimDark"],
    bayMeters: 2.4,
    windowShare: 0.44,
    windowTall: [0.28, 0.84],
    sills: true,
    ...NEW_YORK
  },
  castIron: {
    walls: ["wallCream", "wallStone", "wallBuff", "wallMint"],
    cornices: ["trim", "trimDark"],
    bayMeters: 2.8,
    windowShare: 0.62,
    windowTall: [0.18, 0.88],
    sills: true,
    ...NEW_YORK
  },
  modern: {
    walls: ["wallModern", "wallStone", "wallBuff", "wallCream"],
    cornices: [],
    bayMeters: 2.1,
    windowShare: 0.8,
    windowTall: [0.22, 0.86],
    sills: false,
    ...NEW_YORK
  },
  house: {
    walls: ["wallCream", "wallBuff", "wallStone", "wallModern", "wallMint", "wallCream"],
    cornices: [],
    bayMeters: 2.6,
    windowShare: 0.42,
    windowTall: [0.3, 0.78],
    sills: false,
    balconies: "firstFloor",
    grilles: false,
    projectingSign: false,
    pitched: { tones: ["roofSlate", "roofSlate", "roofTileBrown", "roofTinBlue"], hipShare: 0.3 },
    roofs: CONCRETE_ROOFS
  },
  mansion: {
    walls: ["wallCream", "wallStone", "wallBuff", "wallPink", "wallCream"],
    cornices: [],
    bayMeters: 3.0,
    windowShare: 0.6,
    windowTall: [0.2, 0.8],
    sills: false,
    balconies: "everyFloor",
    grilles: false,
    projectingSign: false,
    pitched: undefined,
    roofs: CONCRETE_ROOFS
  },
  shophouse: {
    walls: ["wallStone", "wallCream", "wallBuff", "wallPink", "wallModern", "wallMint"],
    cornices: [],
    bayMeters: 3.2,
    windowShare: 0.82,
    windowTall: [0.25, 0.8],
    sills: false,
    balconies: "none",
    grilles: false,
    projectingSign: true,
    pitched: undefined,
    roofs: CONCRETE_ROOFS
  },
  bungalow: {
    walls: PASTEL_WALLS,
    cornices: [],
    bayMeters: 2.6,
    windowShare: 0.4,
    windowTall: [0.3, 0.75],
    sills: true,
    balconies: "none",
    grilles: true,
    projectingSign: false,
    pitched: { tones: TIN_ROOFS, hipShare: 0.8 },
    roofs: TAR_ROOFS
  },
  storey: {
    walls: PASTEL_WALLS,
    cornices: ["trim"],
    bayMeters: 2.8,
    windowShare: 0.42,
    windowTall: [0.28, 0.78],
    sills: true,
    balconies: "middleBays",
    grilles: true,
    projectingSign: false,
    pitched: { tones: TIN_ROOFS, hipShare: 0.8 },
    roofs: TAR_ROOFS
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
  /** The pitched roof it takes where its style has one and its shape allows. */
  pitched: { tone: ToneName; hip: boolean } | undefined
}

export function facadeLook(style: FacadeStyle, random: Random): FacadeLook {
  const rules = STYLE_RULES[style]
  const wall = pick(rules.walls, random) ?? "wallBrick"
  const light = wall === "wallCream" || wall === "wallStone" || wall === "wallBuff" || wall === "wallLemon"
  const look: FacadeLook = {
    style,
    wall,
    trim: light ? "trimDark" : "trim",
    cornice: pick(rules.cornices, random),
    roof: pick(rules.roofs, random) ?? "roof",
    pitched: undefined
  }
  if (rules.pitched !== undefined) {
    look.pitched = { tone: pick(rules.pitched.tones, random) ?? "roofSlate", hip: random.next() < rules.pitched.hipShare }
  }
  return look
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
  lights: LightPlan[]
}

/** A lamp on a wall, lit after dark: a small box at a height, and the light it throws on the wall and the ground below. */
export function wallLamp(frame: WallFrame, along: number, bottom: number): { block: WallBlock; light: LightPlan } {
  return {
    block: {
      frame,
      along: [along - DOOR_LAMP.halfWidth, along + DOOR_LAMP.halfWidth],
      height: [bottom, bottom + DOOR_LAMP.tall],
      out: [0, DOOR_LAMP.out],
      tone: "lampGlow"
    },
    light: wallLight(frame, along, bottom, DOOR_LAMP.lightOut, LIGHT_LOOKS.doorLamp)
  }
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

/** Iron bars over a window: three upright and one across, each about an art pixel wide. */
function addGrille(blocks: WallBlock[], frame: WallFrame, centre: number, width: number, bottom: number, top: number): void {
  for (const share of [-0.27, 0, 0.27]) {
    const along = centre + share * width
    blocks.push({ frame, along: [along - 0.06, along + 0.06], height: [bottom, top], out: [0.06, 0.1], tone: "iron" })
  }
  const middle = (bottom + top) / 2
  blocks.push({
    frame,
    along: [centre - width / 2, centre + width / 2],
    height: [middle - 0.06, middle + 0.06],
    out: [0.06, 0.1],
    tone: "iron"
  })
}

/** A balcony from one point along a wall to another at a floor: a slab, and an iron railing or a solid front. */
function addBalcony(
  blocks: WallBlock[],
  frame: WallFrame,
  [from, to]: readonly [number, number],
  floor: number,
  solid: ToneName | undefined
): void {
  blocks.push({ frame, along: [from, to], height: [floor - 0.14, floor], out: [0, 0.95], tone: "wallStone" })
  if (solid !== undefined) {
    blocks.push({ frame, along: [from, to], height: [floor, floor + 0.95], out: [0.88, 0.95], tone: solid })
    return
  }
  blocks.push({ frame, along: [from, to], height: [floor + 0.85, floor + 0.97], out: [0.85, 0.95], tone: "iron" })
  const posts = Math.max(2, Math.round((to - from) / 0.9) + 1)
  for (let post = 0; post < posts; post++) {
    const along = from + ((to - from - 0.1) * post) / (posts - 1)
    blocks.push({ frame, along: [along, along + 0.1], height: [floor, floor + 0.85], out: [0.85, 0.95], tone: "iron" })
  }
}

function addBalconies(
  blocks: WallBlock[],
  frame: WallFrame,
  rules: StyleRules,
  storeys: Storeys,
  bayWidth: number,
  look: FacadeLook
): void {
  if (rules.balconies === "none" || storeys.upperCount === 0 || frame.length < 4) return
  const middle = frame.length / 2
  const half = Math.min(frame.length / 2 - 0.3, Math.max(1.2, bayWidth * 0.6))
  const span: readonly [number, number] =
    rules.balconies === "everyFloor"
      ? [0.3, frame.length - 0.3]
      : rules.balconies === "firstFloor"
        ? [frame.length * 0.2, frame.length * 0.8]
        : [middle - half, middle + half]
  const floors = rules.balconies === "firstFloor" ? 1 : storeys.upperCount
  for (let storey = 0; storey < floors; storey++) {
    addBalcony(
      blocks,
      frame,
      span,
      storeys.groundTop + storey * storeys.upperHeight,
      rules.balconies === "everyFloor" ? look.trim : undefined
    )
  }
}

/** The boards a sign standing out from a front may have, and the neon each is lit in: the board itself, or only its marks. */
const PROJECTING_SIGNS: readonly { board: ToneName; marks: ToneName; neon: NeonTone; lightbox: boolean }[] = [
  { board: "signPink", marks: "letterCream", neon: "neonPink", lightbox: true },
  { board: "signGreen", marks: "letterCream", neon: "neonGreen", lightbox: true },
  { board: "signCream", marks: "letterDeep", neon: "neonCream", lightbox: true },
  { board: "signDeep", marks: "letterCream", neon: "neonCyan", lightbox: false }
]

/**
 * A sign board standing out from a front above the ground floor, its marks running top to bottom on both faces, lit
 * after dark and lighting the wall beside it.
 */
function addProjectingSign(
  blocks: WallBlock[],
  lights: LightPlan[],
  frame: WallFrame,
  storeys: Storeys,
  drawnHeight: number,
  random: Random
): void {
  const along = Math.min(0.8, frame.length * 0.15)
  const bottom = storeys.groundTop + 0.3
  const top = Math.min(drawnHeight - 0.4, bottom + 3.2)
  if (top - bottom < 1.2) return
  const sign = pick(PROJECTING_SIGNS, random)
  if (sign === undefined) return
  const { board, marks, neon, lightbox } = sign
  blocks.push({
    frame,
    along: [along, along + 0.16],
    height: [bottom, top],
    out: [0.25, 1.05],
    tone: board,
    lit: lightbox ? neon : undefined
  })
  for (let mark = top - 0.2; mark - 0.3 > bottom + 0.1; mark -= 0.45) {
    const inset = 0.08 + random.next() * 0.12
    blocks.push({
      frame,
      along: [along - 0.02, along + 0.18],
      height: [mark - 0.3, mark],
      out: [0.33 + inset, 0.97 - inset],
      tone: marks,
      lit: lightbox ? undefined : neon
    })
  }
  lights.push(wallLight(frame, along + 0.08, (bottom + top) / 2, 1.5, neonLight(neon)))
}

/** Windows, doors, trim and wall clutter for one wall of a building, as wide as the wall and as tall as the building. */
export function facadeParts(use: WallUse, look: FacadeLook, storeys: Storeys, drawnHeight: number, random: Random): FacadeParts {
  const { frame, isFront, taken } = use
  const rules = STYLE_RULES[look.style]
  const blocks: WallBlock[] = []
  const props: PropPlacement[] = []
  const doors: Doorway[] = []
  const stoops: Stoop[] = []
  const lights: LightPlan[] = []
  if (frame.length < 1.6) return { blocks, props, doors, stoops, lights }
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
      if (rules.grilles) addGrille(blocks, frame, centre, windowWidth, bottom, top)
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
      if (random.next() < DOOR_LAMP.share) {
        // Over the door, or on its lintel where the ground floor is too low for the gap.
        const lamp = wallLamp(frame, centre, Math.min(doorTop + DOOR_LAMP.above, storeys.groundTop - DOOR_LAMP.tall))
        blocks.push(lamp.block)
        lights.push(lamp.light)
      }
    } else if (storeys.groundTop > 2.4) {
      addWindow(blocks, frame, centre, windowWidth, 1.0, storeys.groundTop - 0.6, look)
      if (rules.grilles) addGrille(blocks, frame, centre, windowWidth, 1.0, storeys.groundTop - 0.6)
    }
  }
  if (isFront) addBalconies(blocks, frame, rules, storeys, bayWidth, look)
  if (isFront && rules.projectingSign && storeys.upperCount > 0 && frame.length >= 4) {
    addProjectingSign(blocks, lights, frame, storeys, drawnHeight, random)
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
  return { blocks, props, doors, stoops, lights }
}

/** How lived-in the roofs are: which styles build decks and on how large a roof, how many have what, and how a large one has more. */
const ROOF_LIFE = {
  decks: new Set<FacadeStyle>(["brownstone", "walkUp", "castIron", "modern", "mansion", "shophouse", "storey"]),
  deckSquareMeters: 60,
  deckShare: 0.3,
  loungerShare: 0.1,
  skylightShare: 0.4,
  againSquareMeters: 200,
  mostAgain: 10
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
  const deck = (): void => {
    if (ROOF_LIFE.decks.has(style) && roofArea >= ROOF_LIFE.deckSquareMeters && random.next() < ROOF_LIFE.deckShare) {
      wanted.push({ model: "roofDeck", margin: 2.7 })
    }
  }
  const furniture = (): void => {
    if (floors >= 4 && roofArea >= 40 && random.next() < 0.6) wanted.push({ model: "bulkhead", margin: 1.8 })
    if (roofArea >= 45 && random.next() < 0.14) wanted.push({ model: "roofGarden", margin: 2.4 })
    if (roofArea >= 45 && random.next() < (style === "house" || style === "mansion" || style === "shophouse" ? 0.3 : 0.14)) {
      wanted.push({ model: "solarPanels", margin: 1.8 })
    }
    if (roofArea >= 40 && random.next() < ROOF_LIFE.loungerShare) wanted.push({ model: "sunLoungers", margin: 1.7 })
    if (roofArea >= 30 && random.next() < ROOF_LIFE.skylightShare) wanted.push({ model: "skylight", margin: 1.1 })
    if (roofArea >= 120 && random.next() < ROOF_LIFE.skylightShare) wanted.push({ model: "skylight", margin: 1.1 })
  }
  // The largest first, while the roof still has room for it.
  deck()
  if ((style === "walkUp" || style === "castIron") && height >= 9 && roofArea >= 70 && random.next() < 0.5) {
    wanted.push({ model: "waterTower", margin: 2.0 })
  }
  if ((style === "shophouse" || style === "mansion") && roofArea >= 30 && random.next() < 0.6) {
    wanted.push({ model: "roofTank", margin: 1.6 })
  }
  if (style === "storey" && roofArea >= 20 && random.next() < 0.75) {
    wanted.push({ model: random.next() < 0.6 ? "polyTank" : "polyTankBlue", margin: 1.0 })
  }
  if (style === "storey" && random.next() < 0.45) wanted.push({ model: "satelliteDish", margin: 0.8 })
  furniture()
  if ((style === "walkUp" || style === "brownstone" || style === "storey") && roofArea >= 50 && random.next() < 0.2)
    wanted.push({ model: "laundryLine", margin: 2.2 })
  if (style === "brownstone") {
    wanted.push({ model: "chimney", margin: 0.6 })
    if (random.next() < 0.5) wanted.push({ model: "chimney", margin: 0.6 })
  } else {
    const vents = style === "modern" ? 3 : 1
    for (let vent = 0; vent < vents; vent++) wanted.push({ model: "roofVent", margin: 0.8 })
  }
  // A large roof has room for more: all of that again for each further stretch, but the tower, tank or dish it has one of.
  const again = Math.min(ROOF_LIFE.mostAgain, Math.floor(roofArea / ROOF_LIFE.againSquareMeters))
  for (let round = 0; round < again; round++) {
    deck()
    furniture()
    if (style !== "brownstone") wanted.push({ model: "roofVent", margin: 0.8 })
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

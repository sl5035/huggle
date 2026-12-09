import { LIGHT_LOOKS, type LightLook } from "./lights"
import type { Corner } from "./models"
import type { ToneName } from "./tones"

/** A colour a figure takes from what it wears or is painted, filled in for each figure. */
export type Slot = "skin" | "hair" | "shirt" | "pants" | "tint"

/** A turn about an axis through a pivot: angle, plus amount times the sine of the figure's phase plus offset, in radians. */
export interface Swing {
  axis: "x" | "y" | "z"
  pivot: Corner
  angle: number
  amount: number
  offset: number
}

/** One box of a figure, in metres: x to its right, y up from its feet, z toward its front. */
export interface FigureBox {
  from: Corner
  to: Corner
  tone: ToneName | Slot
  swing?: Swing
}

export type FigureModel = readonly FigureBox[]

export type FigureKind =
  | "walker"
  | "sitter"
  | "dog"
  | "pigeon"
  | "flyingPigeon"
  | "cat"
  | "puff"
  | "drop"
  | "flag"
  | "laundry"
  | "lamp"
  | "car"
  | "taxi"
  | "bus"
  | "balloon"
  | "plane"
  | "umbrella"

function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tone: ToneName | Slot, swing?: Swing): FigureBox {
  return swing === undefined ? { from: [x0, y0, z0], to: [x1, y1, z1], tone } : { from: [x0, y0, z0], to: [x1, y1, z1], tone, swing }
}

const swingX = (y: number, z: number, angle: number, amount: number, offset: number): Swing => ({
  axis: "x",
  pivot: [0, y, z],
  angle,
  amount,
  offset
})

/** The four hair styles: short, long, a bun, and a cap in the colour of the shirt. */
function hair(style: number): FigureBox[] {
  const top = box(-0.36, 2.1, -0.33, 0.36, 2.36, 0.33, "hair")
  const back = box(-0.36, 1.72, -0.34, 0.36, 2.1, -0.2, "hair")
  if (style === 1) {
    return [
      top,
      box(-0.37, 1.3, -0.36, 0.37, 2.1, -0.18, "hair"),
      box(-0.37, 1.6, -0.2, -0.31, 2.1, 0.12, "hair"),
      box(0.31, 1.6, -0.2, 0.37, 2.1, 0.12, "hair")
    ]
  }
  if (style === 2) return [top, back, box(-0.14, 2.36, -0.26, 0.14, 2.6, 0.02, "hair")]
  if (style === 3) return [back, box(-0.37, 2.1, -0.34, 0.37, 2.42, 0.34, "shirt"), box(-0.3, 2.1, 0.3, 0.3, 2.17, 0.58, "shirt")]
  return [top, back]
}

/**
 * A person drawn about 1.5 times life size, with a big head: about 15 art pixels tall at street zoom. Walking swings the
 * legs and arms; sitting holds the legs out in front, the hips at the figure's origin plus 0.82 m.
 */
function person(style: number, sitting: boolean): FigureModel {
  const leg = (offset: number): Swing => swingX(0.85, 0, sitting ? -1.45 : 0, sitting ? 0 : 0.55, offset)
  const arm = (offset: number): Swing => swingX(1.5, 0, sitting ? -0.5 : 0, sitting ? 0 : 0.45, offset)
  return [
    box(-0.25, 0, -0.12, -0.03, 0.85, 0.12, "pants", leg(0)),
    box(0.03, 0, -0.12, 0.25, 0.85, 0.12, "pants", leg(Math.PI)),
    box(-0.27, 0, -0.14, -0.01, 0.16, 0.2, "trimDark", leg(0)),
    box(0.01, 0, -0.14, 0.27, 0.16, 0.2, "trimDark", leg(Math.PI)),
    box(-0.32, 0.82, -0.17, 0.32, 1.58, 0.17, "shirt"),
    box(-0.45, 0.95, -0.1, -0.32, 1.55, 0.1, "shirt", arm(Math.PI)),
    box(0.32, 0.95, -0.1, 0.45, 1.55, 0.1, "shirt", arm(0)),
    box(-0.45, 0.84, -0.09, -0.33, 0.95, 0.09, "skin", arm(Math.PI)),
    box(0.33, 0.84, -0.09, 0.45, 0.95, 0.09, "skin", arm(0)),
    box(-0.33, 1.58, -0.3, 0.33, 2.22, 0.3, "skin"),
    box(-0.2, 1.84, 0.3, -0.07, 1.98, 0.33, "letterDeep"),
    box(0.07, 1.84, 0.3, 0.2, 1.98, 0.33, "letterDeep"),
    ...hair(style)
  ]
}

/** A dog about a metre long, legs trotting and tail wagging with the figure's phase. */
const DOG: FigureModel = [
  box(-0.17, 0.32, -0.42, 0.17, 0.62, 0.38, "tint"),
  box(-0.16, 0.5, 0.3, 0.16, 0.84, 0.66, "tint"),
  box(-0.08, 0.52, 0.66, 0.08, 0.66, 0.8, "trimDark"),
  box(-0.16, 0.84, 0.34, -0.06, 0.96, 0.48, "tint"),
  box(0.06, 0.84, 0.34, 0.16, 0.96, 0.48, "tint"),
  box(-0.16, 0, 0.18, -0.06, 0.36, 0.3, "tint", swingX(0.34, 0.24, 0, 0.6, 0)),
  box(0.06, 0, 0.18, 0.16, 0.36, 0.3, "tint", swingX(0.34, 0.24, 0, 0.6, Math.PI)),
  box(-0.16, 0, -0.36, -0.06, 0.36, -0.24, "tint", swingX(0.34, -0.3, 0, 0.6, Math.PI)),
  box(0.06, 0, -0.36, 0.16, 0.36, -0.24, "tint", swingX(0.34, -0.3, 0, 0.6, 0)),
  box(-0.04, 0.55, -0.62, 0.04, 0.82, -0.42, "tint", { axis: "z", pivot: [0, 0.55, -0.42], angle: 0, amount: 0.5, offset: 0 })
]

const PIGEON_BODY = [box(-0.11, 0.06, -0.2, 0.11, 0.26, 0.14, "pigeonBody"), box(-0.07, 0.12, -0.32, 0.07, 0.18, -0.2, "pigeonBody")]

/** A pigeon on the ground, pecking with the figure's phase. */
const PIGEON: FigureModel = [...PIGEON_BODY, box(-0.07, 0.2, 0.06, 0.07, 0.36, 0.2, "pigeonNeck", swingX(0.22, 0.1, 0, 0.5, 0))]

/** A pigeon in the air, flapping with the figure's phase. */
const FLYING_PIGEON: FigureModel = [
  ...PIGEON_BODY,
  box(-0.07, 0.2, 0.08, 0.07, 0.32, 0.22, "pigeonNeck"),
  box(-0.4, 0.18, -0.1, -0.1, 0.22, 0.1, "pigeonBody", { axis: "z", pivot: [-0.1, 0.2, 0], angle: 0, amount: 0.8, offset: 0 }),
  box(0.1, 0.18, -0.1, 0.4, 0.22, 0.1, "pigeonBody", { axis: "z", pivot: [0.1, 0.2, 0], angle: 0, amount: 0.8, offset: Math.PI })
]

/** A cat sitting on a step, its tail sweeping slowly with the figure's phase. */
const CAT: FigureModel = [
  box(-0.15, 0, -0.2, 0.15, 0.42, 0.12, "tint"),
  box(-0.15, 0.38, -0.06, 0.15, 0.66, 0.22, "tint"),
  box(-0.14, 0.66, 0, -0.05, 0.76, 0.08, "tint"),
  box(0.05, 0.66, 0, 0.14, 0.76, 0.08, "tint"),
  box(-0.1, 0.5, 0.22, -0.03, 0.56, 0.24, "letterDeep"),
  box(0.03, 0.5, 0.22, 0.1, 0.56, 0.24, "letterDeep"),
  box(-0.04, 0, -0.52, 0.04, 0.07, -0.18, "tint", { axis: "y", pivot: [0, 0, -0.18], angle: 0, amount: 0.6, offset: 0 })
]

/** One puff of steam, a metre across at the figure's scale. */
const PUFF: FigureModel = [box(-0.5, 0, -0.5, 0.5, 1, 0.5, "steam")]

/** One drop of a fountain's water, as large, which catches the fountain's light after dark. */
const DROP: FigureModel = [box(-0.5, 0, -0.5, 0.5, 1, 0.5, "spray")]

/** A flag hanging under a pole that points along +z, rippling strip by strip with the figure's phase. */
const FLAG: FigureModel = [0, 1, 2, 3].map((strip) =>
  box(-0.03, -1.05, 0.3 + strip * 0.3, 0.03, 0, 0.6 + strip * 0.3, "tint", {
    axis: "z",
    pivot: [0, 0, 0],
    angle: 0,
    amount: 0.3,
    offset: strip * 0.7
  })
)

/** Washing pegged to a roof's line, swaying with the figure's phase. */
const LAUNDRY: FigureModel = (["awningPink", "trim", "awningSlate", "flowerYellow"] as const).map((tone, index) => {
  const middle = -1.2 + index * 0.8
  return box(middle - 0.3, 1.15, -0.02, middle + 0.3, 1.82, 0.02, tone, swingX(1.84, 0, 0, 0.3, index * 0.9))
})

/** The lit lamp of a set of lights, through its housing so it shows both ways, at the height the life of the streets gives it. */
const LAMP: FigureModel = [box(-0.16, 0, -0.27, 0.16, 0.28, 0.23, "tint")]

function wheels(halfWidth: number, axles: readonly number[], radius: number): FigureBox[] {
  return axles.flatMap((z) => [
    box(-halfWidth - 0.04, 0, z - radius, -halfWidth + 0.2, radius * 2, z + radius, "trimDark"),
    box(halfWidth - 0.2, 0, z - radius, halfWidth + 0.04, radius * 2, z + radius, "trimDark")
  ])
}

/** A car a little larger than life, its body painted in the figure's tint. */
function car(taxi: boolean): FigureModel {
  return [
    ...wheels(1.02, [1.45, -1.45], 0.31),
    box(-1.0, 0.28, -2.4, 1.0, 1.05, 2.4, "tint"),
    box(-0.92, 1.05, -1.35, 0.92, 1.5, 0.95, "glass"),
    box(-0.9, 1.5, -1.3, 0.9, 1.66, 0.85, "tint"),
    box(-0.85, 0.72, 2.4, -0.55, 0.9, 2.46, "lampGlow"),
    box(0.55, 0.72, 2.4, 0.85, 0.9, 2.46, "lampGlow"),
    box(-0.9, 0.72, -2.46, -0.6, 0.9, -2.4, "lightRed"),
    box(0.6, 0.72, -2.46, 0.9, 0.9, -2.4, "lightRed"),
    ...(taxi ? [box(-0.3, 1.66, -0.35, 0.3, 1.88, 0.05, "trim")] : [])
  ]
}

/** A city bus, cream with a blue band. */
const BUS: FigureModel = [
  ...wheels(1.24, [3.8, -3.6], 0.45),
  box(-1.3, 0.35, -5.8, 1.3, 3.0, 5.8, "trim"),
  box(-1.32, 0.9, -5.8, 1.32, 1.3, 5.8, "busBlue"),
  box(-1.33, 1.6, -5.2, 1.33, 2.55, 4.6, "glass"),
  box(-1.15, 1.3, 5.8, 1.15, 2.7, 5.84, "glass"),
  box(-1.2, 3.0, -5.5, 1.2, 3.18, 5.5, "metal"),
  box(-1.1, 0.6, 5.8, -0.8, 0.85, 5.86, "lampGlow"),
  box(0.8, 0.6, 5.8, 1.1, 0.85, 5.86, "lampGlow"),
  box(-1.1, 0.6, -5.86, -0.8, 0.85, -5.8, "lightRed"),
  box(0.8, 0.6, -5.86, 1.1, 0.85, -5.8, "lightRed")
]

/** A hot-air balloon in pink and yellow, its basket hung below. */
const BALLOON: FigureModel = [
  box(-0.8, 0, -0.8, 0.8, 1.1, 0.8, "wood"),
  ...[-0.7, 0.62].flatMap((x) => [0.62, -0.7].map((z) => box(x, 1.1, z, x + 0.08, 4.6, z + 0.08, "trimDark"))),
  box(-2.2, 4.5, -2.2, 2.2, 6, 2.2, "awningPink"),
  box(-3, 6, -3, 3, 9.5, 3, "flowerYellow"),
  box(-3.05, 7.4, -3.05, 3.05, 8.1, 3.05, "trim"),
  box(-2.3, 9.5, -2.3, 2.3, 11, 2.3, "awningPink"),
  box(-1.2, 11, -1.2, 1.2, 11.5, 1.2, "flowerYellow")
]

/** A small plane crossing high over the city. */
const PLANE: FigureModel = [
  box(-1.3, 0, -9, 1.3, 2.4, 9, "trim"),
  box(-1.32, 0.6, -9, 1.32, 0.9, 9, "awningSlate"),
  box(-1.32, 1.3, -6, 1.32, 1.7, 6, "glass"),
  box(-12, 0.6, -1.5, 12, 1.0, 2.5, "trim"),
  box(-0.15, 2.4, -9, 0.15, 5.2, -6.5, "awningSlate"),
  box(-4, 1.6, -9, 4, 1.9, -7, "trim")
]

/** An umbrella held up in a person's right hand, its canopy in the figure's tint, drawn where the person stands. */
const UMBRELLA: FigureModel = [
  box(0.36, 1.0, -0.03, 0.42, 2.74, 0.03, "trimDark"),
  box(-0.8, 2.72, -0.8, 0.8, 2.86, 0.8, "tint"),
  box(-0.5, 2.86, -0.5, 0.5, 3.0, 0.5, "tint"),
  box(-0.04, 3.0, -0.04, 0.04, 3.12, 0.04, "trimDark")
]

/** Every figure the life of the streets draws, by kind; a walker or sitter takes one of four hair styles. */
export const FIGURES: Readonly<Record<FigureKind, readonly FigureModel[]>> = {
  walker: [0, 1, 2, 3].map((style) => person(style, false)),
  sitter: [0, 1, 2, 3].map((style) => person(style, true)),
  dog: [DOG],
  pigeon: [PIGEON],
  flyingPigeon: [FLYING_PIGEON],
  cat: [CAT],
  puff: [PUFF],
  drop: [DROP],
  flag: [FLAG],
  laundry: [LAUNDRY],
  lamp: [LAMP],
  car: [car(false)],
  taxi: [car(true)],
  bus: [BUS],
  balloon: [BALLOON],
  plane: [PLANE],
  umbrella: [UMBRELLA]
}

/** A light a figure carries, at a point in its own metres; one in the figure's tint takes its colour from the figure. */
export interface FigureLight {
  at: Corner
  look: LightLook
  tinted: boolean
}

const carLights = (halfLength: number): FigureLight[] => [
  { at: [0, 0.5, halfLength + 3.4], look: LIGHT_LOOKS.headlights, tinted: false },
  { at: [0, 0.8, -halfLength - 0.5], look: LIGHT_LOOKS.tailLights, tinted: false }
]

/** The lights the figures carry after dark: headlights ahead of what drives, tail lights behind, and each signal's lit lamp. */
export const FIGURE_LIGHTS: Readonly<Partial<Record<FigureKind, readonly FigureLight[]>>> = {
  car: carLights(2.4),
  taxi: carLights(2.4),
  bus: carLights(5.8),
  lamp: [{ at: [0, 0.14, 0.5], look: LIGHT_LOOKS.signal, tinted: true }]
}

/** How far above the seat of a bench a sitter's figure stands: its hips sit 0.82 m up its body. */
export const SITTER_DROP_METERS = 0.82

export const SKIN: readonly ToneName[] = ["skinLight", "skinPeach", "skinTan", "skinBrown", "skinDeep"]
export const HAIR: readonly ToneName[] = ["hairDark", "hairBrown", "hairBlonde", "hairRed", "hairSilver", "hairDark"]
export const SHIRTS: readonly ToneName[] = [
  "awningGreen",
  "awningPink",
  "awningSlate",
  "awningRed",
  "trim",
  "flagViolet",
  "wallMint",
  "flowerYellow",
  "fruitOrange",
  "shirtSky",
  "globeGreen"
]
export const PANTS: readonly ToneName[] = ["awningSlate", "trimDark", "wood", "woodLight", "signDeep", "awningSlate"]
export const DOG_COATS: readonly ToneName[] = ["wood", "woodLight", "trim", "trimDark", "hairBlonde", "hairBrown"]
export const CAT_COATS: readonly ToneName[] = ["trimDark", "fruitOrange", "trim", "hairSilver", "wood"]
export const UMBRELLAS: readonly ToneName[] = [
  "awningPink",
  "awningRed",
  "flowerYellow",
  "awningSlate",
  "awningGreen",
  "flagViolet",
  "shirtSky",
  "trimDark"
]
export const CAR_PAINT: readonly ToneName[] = [
  "awningRed",
  "awningSlate",
  "trim",
  "awningGreen",
  "wallMint",
  "flagViolet",
  "wallSalmon",
  "shirtSky"
]

/** What a person wears, from the number the life of the streets gives them: the same number, the same person. */
export interface PersonLook {
  style: number
  skin: ToneName
  hair: ToneName
  shirt: ToneName
  pants: ToneName
}

const pick = (list: readonly ToneName[], value: number): ToneName => list[value % list.length] ?? "trim"

/** How many different people readLook tells apart. */
export const LOOK_COUNT = 4 * SKIN.length * HAIR.length * SHIRTS.length * PANTS.length

/** Fills a look from a person's number, so drawing a crowd allocates nothing. */
export function readLook(look: number, into: PersonLook): PersonLook {
  let rest = Math.max(0, Math.floor(look))
  into.style = rest % 4
  rest = Math.floor(rest / 4)
  into.skin = pick(SKIN, rest)
  rest = Math.floor(rest / SKIN.length)
  into.hair = pick(HAIR, rest)
  rest = Math.floor(rest / HAIR.length)
  into.shirt = pick(SHIRTS, rest)
  into.pants = pick(PANTS, Math.floor(rest / SHIRTS.length))
  return into
}

import type { ToneName } from "./tones"

export type Corner = readonly [number, number, number]

/** One box of a model, in metres: x to the model's right, y up from its base, z toward its front. */
export interface ModelBox {
  from: Corner
  to: Corner
  tone: ToneName
}

export type Model = readonly ModelBox[]

function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tone: ToneName): ModelBox {
  return { from: [x0, y0, z0], to: [x1, y1, z1], tone }
}

/** A square canopy of four quarters in two tones, like a striped umbrella seen from above. */
function umbrella(half: number, bottom: number, top: number, first: ToneName, second: ToneName): ModelBox[] {
  return [
    box(-half, bottom, -half, 0, top, 0, first),
    box(0, bottom, -half, half, top, 0, second),
    box(-half, bottom, 0, 0, top, half, second),
    box(0, bottom, 0, half, top, half, first),
    box(-half / 2, top, -half / 2, half / 2, top + 0.12, half / 2, first)
  ]
}

/** The top of a bench's seat, where the life of the streets sits people down. */
export const BENCH_SEAT_METERS = 0.56

/**
 * Huggle's street furniture and roof clutter, drawn a little larger than life so it reads at street zoom.
 * Wall-mounted models have their back at z = 0, against the wall.
 */
export const MODELS = {
  lamp: [
    box(-0.18, 0, -0.18, 0.18, 0.4, 0.18, "iron"),
    box(-0.1, 0.4, -0.1, 0.1, 3.4, 0.1, "iron"),
    box(-0.32, 3.4, -0.32, 0.32, 4.0, 0.32, "lampGlow"),
    box(-0.22, 4.0, -0.22, 0.22, 4.16, 0.22, "iron")
  ],
  hydrant: [
    box(-0.22, 0, -0.22, 0.22, 0.62, 0.22, "hydrantRed"),
    box(-0.34, 0.34, -0.09, 0.34, 0.48, 0.09, "hydrantRed"),
    box(-0.15, 0.62, -0.15, 0.15, 0.78, 0.15, "trim")
  ],
  bench: [
    box(-0.8, 0, -0.22, -0.68, 0.45, 0.22, "iron"),
    box(0.68, 0, -0.22, 0.8, 0.45, 0.22, "iron"),
    box(-0.9, 0.45, -0.25, 0.9, BENCH_SEAT_METERS, 0.28, "wood"),
    box(-0.9, 0.56, -0.32, 0.9, 1.05, -0.22, "wood")
  ],
  wasteBasket: [box(-0.26, 0, -0.26, 0.26, 0.8, 0.26, "basketGreen"), box(-0.3, 0.8, -0.3, 0.3, 0.9, 0.3, "iron")],
  picnicTable: [
    box(-0.95, 0, -0.08, -0.82, 0.72, 0.08, "wood"),
    box(0.82, 0, -0.08, 0.95, 0.72, 0.08, "wood"),
    box(-1.0, 0.72, -0.42, 1.0, 0.82, 0.42, "woodLight"),
    box(-1.0, 0.4, 0.58, 1.0, 0.5, 0.86, "woodLight"),
    box(-1.0, 0.4, -0.86, 1.0, 0.5, -0.58, "woodLight")
  ],
  drinkingFountain: [box(-0.2, 0, -0.2, 0.2, 0.9, 0.2, "metal"), box(-0.32, 0.9, -0.32, 0.32, 1.02, 0.32, "trimDark")],
  subwayEntrance: [
    box(-0.95, 0.07, -1.7, 0.95, 0.09, 1.8, "stairDark"),
    box(-1.05, 0, -1.8, -0.95, 1.0, 1.8, "subwayGreen"),
    box(0.95, 0, -1.8, 1.05, 1.0, 1.8, "subwayGreen"),
    box(-1.05, 0, -1.8, 1.05, 1.0, -1.7, "subwayGreen"),
    box(-1.2, 0, 1.55, -1.04, 2.3, 1.71, "subwayGreen"),
    box(1.04, 0, 1.55, 1.2, 2.3, 1.71, "subwayGreen"),
    box(-1.38, 2.3, 1.37, -0.86, 2.82, 1.89, "globeGreen"),
    box(0.86, 2.3, 1.37, 1.38, 2.82, 1.89, "globeGreen")
  ],
  hotDogCart: [
    box(-0.7, 0, -0.5, -0.4, 0.4, -0.42, "iron"),
    box(0.4, 0, -0.5, 0.7, 0.4, -0.42, "iron"),
    box(-0.85, 0.35, -0.45, 0.85, 1.05, 0.45, "metal"),
    box(-0.9, 1.05, -0.5, 0.9, 1.13, 0.5, "trim"),
    box(-0.45, 0.5, 0.45, 0.45, 0.9, 0.47, "awningRed"),
    box(-0.04, 1.13, -0.04, 0.04, 2.25, 0.04, "iron"),
    ...umbrella(1.15, 2.25, 2.4, "awningPink", "awningCream")
  ],
  waterTower: [
    box(-1.0, 0, -1.0, -0.84, 1.4, -0.84, "iron"),
    box(0.84, 0, -1.0, 1.0, 1.4, -0.84, "iron"),
    box(-1.0, 0, 0.84, -0.84, 1.4, 1.0, "iron"),
    box(0.84, 0, 0.84, 1.0, 1.4, 1.0, "iron"),
    box(-1.35, 1.4, -1.35, 1.35, 1.55, 1.35, "wood"),
    box(-1.3, 1.55, -0.8, 1.3, 4.2, 0.8, "woodLight"),
    box(-0.8, 1.55, -1.3, 0.8, 4.2, 1.3, "woodLight"),
    box(-1.34, 2.6, -0.84, 1.34, 2.72, 0.84, "iron"),
    box(-0.84, 2.6, -1.34, 0.84, 2.72, 1.34, "iron"),
    box(-1.05, 4.2, -1.05, 1.05, 4.6, 1.05, "wood"),
    box(-0.6, 4.6, -0.6, 0.6, 4.95, 0.6, "wood"),
    box(-0.12, 4.95, -0.12, 0.12, 5.25, 0.12, "iron")
  ],
  acUnit: [box(-0.36, 0, 0, 0.36, 0.44, 0.46, "metal"), box(-0.28, 0.08, 0.47, 0.28, 0.36, 0.47, "trimDark")],
  flowerBox: [
    box(-0.5, 0, 0, 0.5, 0.26, 0.32, "wood"),
    box(-0.46, 0.26, 0.06, -0.18, 0.46, 0.28, "flowerPink"),
    box(-0.16, 0.26, 0.06, 0.14, 0.42, 0.28, "leaf"),
    box(0.16, 0.26, 0.06, 0.46, 0.48, 0.28, "flowerRed")
  ],
  bulkhead: [
    box(-1.2, 0, -1.0, 1.2, 2.3, 1.0, "wallStone"),
    box(-0.4, 0, 1.0, 0.4, 1.8, 1.03, "door"),
    box(-1.3, 2.3, -1.1, 1.3, 2.45, 1.1, "trimDark")
  ],
  chimney: [box(-0.3, 0, -0.3, 0.3, 1.4, 0.3, "wallDeepBrick"), box(-0.36, 1.4, -0.36, 0.36, 1.52, 0.36, "trimDark")],
  roofVent: [box(-0.45, 0, -0.45, 0.45, 0.7, 0.45, "metal"), box(-0.3, 0.7, -0.3, 0.3, 0.85, 0.3, "trimDark")],
  roofGarden: [
    box(-2.0, 0, -2.0, 2.0, 0.08, 2.0, "roofGarden"),
    box(-1.9, 0.08, -1.9, -1.2, 0.55, -1.2, "wood"),
    box(-1.85, 0.55, -1.85, -1.25, 1.15, -1.25, "leaf"),
    box(1.2, 0.08, 1.2, 1.9, 0.55, 1.9, "wood"),
    box(1.25, 0.55, 1.25, 1.85, 1.0, 1.85, "flowerPink"),
    box(-0.4, 0.08, -0.4, 0.4, 0.75, 0.4, "trim"),
    box(-0.04, 0.75, -0.04, 0.04, 2.0, 0.04, "iron"),
    ...umbrella(1.0, 2.0, 2.14, "awningGreen", "awningCream")
  ],
  planter: [
    box(-0.4, 0, -0.4, 0.4, 0.5, 0.4, "wood"),
    box(-0.36, 0.5, -0.36, 0.36, 1.0, 0.36, "leaf"),
    box(-0.2, 1.0, -0.2, 0.2, 1.2, 0.2, "leafLight")
  ],
  cafeTable: [
    box(-0.05, 0, -0.05, 0.05, 0.72, 0.05, "iron"),
    box(-0.42, 0.72, -0.42, 0.42, 0.8, 0.42, "trim"),
    box(-0.88, 0, -0.2, -0.54, 0.46, 0.2, "iron"),
    box(-0.88, 0.46, -0.2, -0.8, 0.9, 0.2, "iron"),
    box(0.54, 0, -0.2, 0.88, 0.46, 0.2, "iron"),
    box(0.8, 0.46, -0.2, 0.88, 0.9, 0.2, "iron"),
    box(-0.04, 0.8, -0.04, 0.04, 2.1, 0.04, "iron"),
    ...umbrella(1.0, 2.1, 2.24, "awningPink", "awningCream")
  ],
  sandwichBoard: [box(-0.3, 0, -0.16, 0.3, 0.92, 0.16, "signDeep"), box(-0.24, 0.16, 0.16, 0.24, 0.82, 0.18, "trim")],
  flowerBuckets: [
    box(-0.62, 0, -0.2, -0.24, 0.36, 0.2, "metal"),
    box(-0.6, 0.36, -0.18, -0.26, 0.74, 0.18, "flowerPink"),
    box(-0.19, 0, -0.2, 0.19, 0.36, 0.2, "metal"),
    box(-0.17, 0.36, -0.18, 0.17, 0.8, 0.18, "flowerYellow"),
    box(0.24, 0, -0.2, 0.62, 0.36, 0.2, "metal"),
    box(0.26, 0.36, -0.18, 0.6, 0.7, 0.18, "flowerRed")
  ],
  fruitStand: [
    box(-1.0, 0, -0.1, 1.0, 0.7, 0.62, "wood"),
    box(-0.96, 0.7, 0.02, -0.34, 0.86, 0.56, "flowerRed"),
    box(-0.3, 0.7, 0.02, 0.3, 0.86, 0.56, "fruitOrange"),
    box(0.34, 0.7, 0.02, 0.96, 0.86, 0.56, "leafLight"),
    box(-0.96, 0.86, -0.1, 0.96, 1.02, 0.2, "flowerYellow")
  ],
  tree: [
    box(-0.16, 0, -0.16, 0.16, 2.2, 0.16, "wood"),
    box(-1.1, 2.0, -0.6, 1.1, 2.9, 0.6, "leafDark"),
    box(-0.6, 2.0, -1.1, 0.6, 2.9, 1.1, "leafDark"),
    box(-1.0, 2.9, -1.0, 1.0, 3.9, 1.0, "leaf"),
    box(-0.6, 3.9, -0.6, 0.6, 4.5, 0.6, "leafLight")
  ],
  tallTree: [
    box(-0.16, 0, -0.16, 0.16, 2.4, 0.16, "wood"),
    box(-0.9, 2.2, -0.9, 0.9, 3.4, 0.9, "leafDark"),
    box(-0.75, 3.4, -0.75, 0.75, 4.6, 0.75, "leaf"),
    box(-0.45, 4.6, -0.45, 0.45, 5.6, 0.45, "leafLight")
  ],
  // Lights on a pole at the curb, facing the cars that come; which lamp is lit is drawn with the life of the streets.
  trafficLight: [
    box(-0.1, 0, -0.1, 0.1, 3.6, 0.1, "iron"),
    box(-0.22, 2.55, -0.2, 0.22, 3.6, 0.16, "iron"),
    box(-0.3, 3.6, -0.3, 0.3, 3.68, 0.3, "iron")
  ],
  // A concrete pole at the curb carrying the wires, a transformer, and a lamp over the street, as Japan's streets have.
  utilityPole: [
    box(-0.14, 0, -0.14, 0.14, 7.4, 0.14, "wallStone"),
    box(-0.07, 6.8, -0.95, 0.07, 6.94, 0.95, "iron"),
    box(-0.04, 6.94, -0.95, 0.04, 7.1, -0.85, "trim"),
    box(-0.04, 6.94, 0.85, 0.04, 7.1, 0.95, "trim"),
    box(-0.3, 5.2, -0.62, 0.3, 6.0, -0.14, "metal"),
    box(-0.05, 4.3, 0.14, 0.05, 4.4, 1.0, "iron"),
    box(-0.18, 4.08, 0.78, 0.18, 4.3, 1.14, "lampGlow")
  ],
  // Two drink machines side by side against a wall, their fronts lit after dark.
  vendingMachine: [
    box(-0.95, 0, 0, -0.05, 1.83, 0.72, "trim"),
    box(0.05, 0, 0, 0.95, 1.83, 0.72, "awningRed"),
    box(-0.85, 0.95, 0.72, -0.15, 1.62, 0.74, "glassShop"),
    box(0.15, 0.95, 0.72, 0.85, 1.62, 0.74, "glassShop"),
    box(-0.7, 0.22, 0.72, -0.3, 0.42, 0.74, "trimDark"),
    box(0.3, 0.22, 0.72, 0.7, 0.42, 0.74, "trimDark")
  ],
  // A panel water tank on a steel stand, on the flat roofs of Japan's shop buildings and flats.
  roofTank: [
    box(-1.0, 0, -0.7, -0.88, 0.7, -0.58, "iron"),
    box(0.88, 0, -0.7, 1.0, 0.7, -0.58, "iron"),
    box(-1.0, 0, 0.58, -0.88, 0.7, 0.7, "iron"),
    box(0.88, 0, 0.58, 1.0, 0.7, 0.7, "iron"),
    box(-1.1, 0.7, -0.8, 1.1, 2.2, 0.8, "wallModern"),
    box(-1.12, 1.42, -0.82, 1.12, 1.5, 0.82, "trim"),
    box(-1.14, 2.2, -0.84, 1.14, 2.3, 0.84, "trim"),
    box(0.9, 0.7, 0.8, 1.0, 2.3, 0.88, "iron")
  ],
  // A plastic water tank on an iron stand, as on roofs across Lagos, in dark plastic or blue.
  polyTank: [
    box(-0.6, 0, -0.6, -0.5, 1.2, -0.5, "iron"),
    box(0.5, 0, -0.6, 0.6, 1.2, -0.5, "iron"),
    box(-0.6, 0, 0.5, -0.5, 1.2, 0.6, "iron"),
    box(0.5, 0, 0.5, 0.6, 1.2, 0.6, "iron"),
    box(-0.7, 1.2, -0.7, 0.7, 1.28, 0.7, "iron"),
    box(-0.72, 1.28, -0.42, 0.72, 2.7, 0.42, "tankDark"),
    box(-0.42, 1.28, -0.72, 0.42, 2.7, 0.72, "tankDark"),
    box(-0.3, 2.7, -0.3, 0.3, 2.86, 0.3, "tankDark")
  ],
  polyTankBlue: [
    box(-0.6, 0, -0.6, -0.5, 1.2, -0.5, "iron"),
    box(0.5, 0, -0.6, 0.6, 1.2, -0.5, "iron"),
    box(-0.6, 0, 0.5, -0.5, 1.2, 0.6, "iron"),
    box(0.5, 0, 0.5, 0.6, 1.2, 0.6, "iron"),
    box(-0.7, 1.2, -0.7, 0.7, 1.28, 0.7, "iron"),
    box(-0.72, 1.28, -0.42, 0.72, 2.7, 0.42, "tankBlue"),
    box(-0.42, 1.28, -0.72, 0.42, 2.7, 0.72, "tankBlue"),
    box(-0.3, 2.7, -0.3, 0.3, 2.86, 0.3, "trim")
  ],
  satelliteDish: [
    box(-0.06, 0, -0.06, 0.06, 0.7, 0.06, "iron"),
    box(-0.5, 0.6, 0, 0.5, 1.5, 0.1, "trim"),
    box(-0.03, 1.02, 0.1, 0.03, 1.08, 0.66, "iron"),
    box(-0.07, 0.98, 0.6, 0.07, 1.12, 0.72, "trimDark")
  ],
  // A roadside stall under a big umbrella, selling snacks, drinks and phone credit.
  kiosk: [
    box(-0.8, 0, -0.5, 0.8, 1.0, 0.5, "tankBlue"),
    box(-0.86, 1.0, -0.56, 0.86, 1.08, 0.56, "woodLight"),
    box(-0.7, 1.08, -0.4, -0.25, 1.36, 0.0, "fruitOrange"),
    box(-0.15, 1.08, -0.4, 0.3, 1.3, 0.0, "flowerYellow"),
    box(0.4, 1.08, -0.4, 0.75, 1.44, 0.0, "flowerRed"),
    box(-0.04, 1.08, 0.3, 0.04, 2.3, 0.38, "iron"),
    ...umbrella(1.25, 2.3, 2.45, "awningRed", "awningCream")
  ],
  // Two posts and a line on a roof; the washing on it is drawn with the life of the streets.
  laundryLine: [
    box(-1.8, 0, -0.06, -1.66, 1.9, 0.06, "wood"),
    box(1.66, 0, -0.06, 1.8, 1.9, 0.06, "wood"),
    box(-1.8, 1.8, -0.04, 1.8, 1.88, 0.04, "trim")
  ]
} as const satisfies Readonly<Record<string, Model>>

export type ModelName = keyof typeof MODELS

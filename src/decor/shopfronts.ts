import type { ModelName } from "../art/models"
import type { ToneName } from "../art/tones"
import { onWall } from "./ground"
import type { Doorway, PropPlacement, SignPlan, WallBlock, WallFrame } from "./plan"

/** What a sign can say. The words themselves are user-facing text, kept with the rest of it and handed to the meshing. */
export const SIGN_KINDS = [
  "cafe",
  "coffee",
  "bakery",
  "flowers",
  "gelato",
  "pizza",
  "pasta",
  "sushi",
  "noodles",
  "tacos",
  "burgers",
  "curry",
  "bistro",
  "thai",
  "diner",
  "eats",
  "bar",
  "pub",
  "snacks",
  "deli",
  "bodega",
  "market",
  "books",
  "clothes",
  "salon",
  "wine",
  "records",
  "shoes",
  "gifts",
  "games",
  "paper",
  "bikes",
  "bank",
  "pharmacy",
  "cleaners",
  "gym",
  "theater",
  "gallery",
  "hotel",
  "shop"
] as const

export type SignKind = (typeof SIGN_KINDS)[number]

/** How a shopfront looks: its sign, the two stripes of its awning, and what stands outside on the sidewalk. */
export interface ShopfrontStyle {
  sign: SignKind
  awning: readonly [ToneName, ToneName]
  board: ToneName
  letters: ToneName
  outside: readonly ModelName[]
}

/** A rule matches when every tag it names has that value; "*" takes any value. */
export interface ShopfrontRule {
  when: Readonly<Record<string, string>>
  style: ShopfrontStyle
}

function style(
  sign: SignKind,
  awning: readonly [ToneName, ToneName],
  board: ToneName,
  letters: ToneName,
  outside: readonly ModelName[] = []
): ShopfrontStyle {
  return { sign, awning, board, letters, outside }
}

const PINK: readonly [ToneName, ToneName] = ["awningPink", "awningCream"]
const GREEN: readonly [ToneName, ToneName] = ["awningGreen", "awningCream"]
const RED: readonly [ToneName, ToneName] = ["awningRed", "awningCream"]
const SLATE: readonly [ToneName, ToneName] = ["awningSlate", "awningCream"]

/** The first rule that matches a place's tags decides its shopfront. Specific rules come before general ones. */
export const SHOPFRONT_RULES: readonly ShopfrontRule[] = [
  { when: { amenity: "cafe" }, style: style("cafe", PINK, "signDeep", "letterCream", ["cafeTable", "cafeTable"]) },
  { when: { shop: "coffee" }, style: style("coffee", SLATE, "signCream", "letterDeep", ["sandwichBoard"]) },
  { when: { shop: "bakery" }, style: style("bakery", RED, "signCream", "letterDeep", ["sandwichBoard"]) },
  { when: { shop: "pastry" }, style: style("bakery", PINK, "signCream", "letterDeep", ["sandwichBoard"]) },
  { when: { shop: "florist" }, style: style("flowers", GREEN, "signGreen", "letterCream", ["flowerBuckets", "flowerBuckets"]) },
  { when: { amenity: "ice_cream" }, style: style("gelato", PINK, "signPink", "letterCream", ["sandwichBoard"]) },
  { when: { cuisine: "pizza" }, style: style("pizza", RED, "signDeep", "letterGlow") },
  {
    when: { amenity: "restaurant", cuisine: "italian" },
    style: style("pasta", GREEN, "signCream", "letterDeep", ["planter", "cafeTable"])
  },
  { when: { amenity: "restaurant", cuisine: "japanese" }, style: style("sushi", SLATE, "signCream", "letterDeep", ["planter"]) },
  { when: { amenity: "restaurant", cuisine: "sushi" }, style: style("sushi", SLATE, "signCream", "letterDeep", ["planter"]) },
  { when: { amenity: "restaurant", cuisine: "chinese" }, style: style("noodles", RED, "signDeep", "letterGlow") },
  { when: { cuisine: "mexican" }, style: style("tacos", ["awningGreen", "awningPink"], "signPink", "letterCream", ["cafeTable"]) },
  { when: { cuisine: "burger" }, style: style("burgers", RED, "signCream", "letterDeep") },
  { when: { amenity: "restaurant", cuisine: "indian" }, style: style("curry", PINK, "signDeep", "letterGlow", ["planter"]) },
  {
    when: { amenity: "restaurant", cuisine: "french" },
    style: style("bistro", SLATE, "signDeep", "letterGlow", ["cafeTable", "cafeTable"])
  },
  { when: { amenity: "restaurant", cuisine: "thai" }, style: style("thai", GREEN, "signDeep", "letterGlow", ["planter"]) },
  { when: { amenity: "restaurant", cuisine: "american" }, style: style("diner", RED, "signCream", "letterDeep") },
  { when: { amenity: "restaurant", cuisine: "diner" }, style: style("diner", RED, "signCream", "letterDeep") },
  { when: { amenity: "restaurant" }, style: style("eats", GREEN, "signDeep", "letterGlow", ["planter"]) },
  { when: { amenity: "bar" }, style: style("bar", SLATE, "signDeep", "letterGlow", ["sandwichBoard"]) },
  { when: { amenity: "pub" }, style: style("pub", GREEN, "signDeep", "letterGlow", ["sandwichBoard"]) },
  { when: { amenity: "fast_food" }, style: style("snacks", RED, "signCream", "letterDeep") },
  { when: { shop: "deli" }, style: style("deli", GREEN, "signCream", "letterDeep", ["fruitStand"]) },
  { when: { shop: "convenience" }, style: style("bodega", RED, "signCream", "letterDeep", ["fruitStand"]) },
  { when: { shop: "supermarket" }, style: style("market", GREEN, "signCream", "letterDeep", ["fruitStand"]) },
  { when: { shop: "greengrocer" }, style: style("market", GREEN, "signCream", "letterDeep", ["fruitStand"]) },
  { when: { shop: "books" }, style: style("books", SLATE, "signCream", "letterDeep") },
  { when: { shop: "clothes" }, style: style("clothes", PINK, "signDeep", "letterCream") },
  { when: { shop: "beauty" }, style: style("salon", PINK, "signPink", "letterCream") },
  { when: { shop: "hairdresser" }, style: style("salon", PINK, "signPink", "letterCream") },
  { when: { shop: "cosmetics" }, style: style("salon", PINK, "signPink", "letterCream") },
  { when: { shop: "alcohol" }, style: style("wine", RED, "signDeep", "letterCream") },
  { when: { shop: "wine" }, style: style("wine", RED, "signDeep", "letterCream") },
  { when: { shop: "music" }, style: style("records", SLATE, "signDeep", "letterGlow") },
  { when: { shop: "shoes" }, style: style("shoes", SLATE, "signCream", "letterDeep") },
  { when: { shop: "gift" }, style: style("gifts", PINK, "signCream", "letterDeep") },
  { when: { shop: "games" }, style: style("games", GREEN, "signDeep", "letterGlow") },
  { when: { shop: "stationery" }, style: style("paper", SLATE, "signCream", "letterDeep") },
  { when: { shop: "bicycle" }, style: style("bikes", GREEN, "signDeep", "letterCream") },
  { when: { amenity: "bank" }, style: style("bank", SLATE, "signCream", "letterDeep") },
  { when: { amenity: "pharmacy" }, style: style("pharmacy", GREEN, "signCream", "letterDeep") },
  { when: { shop: "dry_cleaning" }, style: style("cleaners", SLATE, "signCream", "letterDeep") },
  { when: { shop: "laundry" }, style: style("cleaners", SLATE, "signCream", "letterDeep") },
  { when: { leisure: "fitness_centre" }, style: style("gym", RED, "signDeep", "letterCream") },
  { when: { amenity: "theatre" }, style: style("theater", RED, "signDeep", "letterGlow") },
  { when: { amenity: "cinema" }, style: style("theater", RED, "signDeep", "letterGlow") },
  { when: { tourism: "gallery" }, style: style("gallery", SLATE, "signCream", "letterDeep") },
  { when: { tourism: "museum" }, style: style("gallery", SLATE, "signCream", "letterDeep") },
  { when: { tourism: "hotel" }, style: style("hotel", GREEN, "signDeep", "letterGlow", ["planter", "planter"]) },
  { when: { shop: "*" }, style: style("shop", SLATE, "signCream", "letterDeep") }
]

/** The shopfront for a place, or undefined when its tags name nothing that has one (a bench, a school, a church). */
export function shopfrontFor(tags: Readonly<Record<string, string>>): ShopfrontStyle | undefined {
  const rule = SHOPFRONT_RULES.find(({ when }) =>
    Object.entries(when).every(([key, value]) => (value === "*" ? tags[key] !== undefined : tags[key] === value))
  )
  return rule?.style
}

/** How much of a wall one shopfront takes, at most and at least. */
export const SHOPFRONT_WIDTH = { most: 6.5, least: 3.2 }
/** A ground floor that holds a shopfront is at least this tall: a door for people drawn larger than life, and a sign above it. */
export const SHOPFRONT_FLOOR_METERS = 4.4

const BOARD_METERS = 1.5
const AWNING_STEP = { out: 0.45, drop: 0.2 }
const AWNING_STRIPE_METERS = 0.42
const DOOR_WIDTH_METERS = 1.1
const OUTSIDE_METERS = 1.9

export interface ShopfrontParts {
  blocks: WallBlock[]
  sign: SignPlan
  props: PropPlacement[]
  door: Doorway
}

/** The glass, door, sign board, striped awning and sidewalk props of one shopfront on a ground floor floorTop tall. */
export function shopfrontParts(frame: WallFrame, along: readonly [number, number], floorTop: number, look: ShopfrontStyle): ShopfrontParts {
  const [start, end] = along
  const boardBottom = floorTop - BOARD_METERS - 0.1
  const doorTop = Math.min(2.7, boardBottom - 0.05)
  const doorStart = end - 0.2 - DOOR_WIDTH_METERS
  const blocks: WallBlock[] = [
    { frame, along: [start + 0.1, end - 0.1], height: [0, 0.45], out: [0, 0.1], tone: look.board },
    { frame, along: [start + 0.15, doorStart - 0.1], height: [0.35, doorTop + 0.1], out: [0.02, 0.02], tone: look.board },
    { frame, along: [start + 0.25, doorStart - 0.2], height: [0.45, doorTop], out: [0.04, 0.04], tone: "glassShop" },
    { frame, along: [doorStart - 0.1, end - 0.1], height: [0, doorTop + 0.1], out: [0.02, 0.02], tone: look.board },
    { frame, along: [doorStart, end - 0.2], height: [0, doorTop], out: [0.04, 0.04], tone: "door" },
    { frame, along: [start, end], height: [boardBottom, floorTop - 0.1], out: [0, 0.22], tone: look.board }
  ]
  // The awning hangs under the board in steps, each further out and lower, striped across its width.
  const stripes = Math.max(1, Math.round((end - start) / AWNING_STRIPE_METERS))
  const stripeWidth = (end - start) / stripes
  for (let step = 0; step < 3; step++) {
    const top = boardBottom - 0.05 - step * AWNING_STEP.drop
    const bottom = step === 2 ? top - AWNING_STEP.drop - 0.22 : top - AWNING_STEP.drop - 0.04
    for (let stripe = 0; stripe < stripes; stripe++) {
      blocks.push({
        frame,
        along: [start + stripe * stripeWidth, start + (stripe + 1) * stripeWidth],
        height: [bottom, top],
        out: [step * AWNING_STEP.out, (step + 1) * AWNING_STEP.out + 0.04],
        tone: look.awning[stripe % 2] ?? look.awning[0]
      })
    }
  }
  const sign: SignPlan = {
    frame,
    along: [start + 0.15, end - 0.15],
    height: [boardBottom + 0.1, floorTop - 0.2],
    out: 0.24,
    kind: look.sign,
    tone: look.letters
  }
  const props = look.outside.map((model, index) => {
    const point = onWall(frame, start + ((index + 1) * (end - start)) / (look.outside.length + 1), OUTSIDE_METERS)
    return { model, x: point.x, y: 0, z: point.z, front: frame.outward, scale: 1 }
  })
  const door = { point: onWall(frame, end - 0.2 - DOOR_WIDTH_METERS / 2, 0.6), outward: frame.outward, shop: true }
  return { blocks, sign, props, door }
}

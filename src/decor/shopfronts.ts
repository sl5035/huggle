import { columnsOf, LETTER_PIXEL_METERS, signLettering } from "../art/font"
import { LIGHT_LOOKS, neonLight } from "../art/lights"
import type { ModelName } from "../art/models"
import type { NeonTone, ToneName } from "../art/tones"
import { UNCARING_WORDS } from "../art/words"
import { onWall } from "./ground"
import { wallLight } from "./lights"
import type { Doorway, LightPlan, PropPlacement, SignPlan, WallBlock, WallFrame } from "./plan"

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

/** The neon a shop burns after dark where people eat, drink and go out at night: a kind not here lights its own sign. */
export const SIGN_NEON: Readonly<Partial<Record<SignKind, NeonTone>>> = {
  cafe: "neonAmber",
  gelato: "neonPink",
  pizza: "neonRed",
  pasta: "neonGreen",
  sushi: "neonCyan",
  noodles: "neonRed",
  tacos: "neonGreen",
  burgers: "neonRed",
  curry: "neonAmber",
  bistro: "neonAmber",
  thai: "neonGreen",
  diner: "neonCyan",
  eats: "neonAmber",
  bar: "neonPink",
  pub: "neonGreen",
  snacks: "neonRed",
  bodega: "neonAmber",
  wine: "neonViolet",
  records: "neonViolet",
  games: "neonCyan",
  salon: "neonPink",
  pharmacy: "neonGreen",
  cleaners: "neonCyan",
  gym: "neonCyan",
  theater: "neonAmber",
  hotel: "neonCyan"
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

/** How much of a wall one shopfront takes: at least, at most, and at most for a name that needs more. */
export const SHOPFRONT_WIDTH = { least: 3.2, most: 6.5, widest: 9 }
/** How tall a ground floor with a shopfront is: a door for people drawn larger than life, and a sign of one line or two above. */
export const SHOPFRONT_FLOOR_METERS = { oneLine: 4.4, twoLines: 5 }

const BOARD_METERS = { oneLine: 1.5, twoLines: 2.1 }
/** The board left bare at either end of a sign. */
const SIGN_MARGIN_METERS = 0.15
const DOOR_TOP_METERS = 2.7
/** Words a sign shortens, as signs do, when a name would not fit in full. */
const SHORTENED = new Map([
  ["STREET", "ST"],
  ["AVENUE", "AVE"],
  ["COMPANY", "CO"],
  ["AND", "&"]
])
const AWNING_STEP = { out: 0.45, drop: 0.2 }
const AWNING_STRIPE_METERS = 0.42
const DOOR_WIDTH_METERS = 1.1
const OUTSIDE_METERS = 1.9
/** The window's light falls on the sidewalk from this far out from the glass, below a person's shoulder. */
const WINDOW_LIGHT = { out: 1.6, height: 1.2 }
/** A neon tube runs along the top of the sign board, about an art pixel thick, and lights the wall from this far out. */
const NEON_TUBE = { thick: 0.16, out: 0.34, lightOut: 0.9 }

export interface ShopfrontParts {
  blocks: WallBlock[]
  sign: SignPlan
  props: PropPlacement[]
  door: Doorway
  lights: LightPlan[]
}

function widestLineMeters(lines: readonly string[]): number {
  return Math.max(...lines.map(columnsOf)) * LETTER_PIXEL_METERS.least
}

/** Words in one line, or in two split where the wider is narrowest, whichever is fewer and fits widthMeters. */
function linesThatFit(words: readonly string[], widthMeters: number, mostLines: 1 | 2): string[] | undefined {
  const choices = [[words.join(" ")]]
  if (mostLines === 2) {
    const splits = words.slice(1).map((_, index) => [words.slice(0, index + 1).join(" "), words.slice(index + 1).join(" ")])
    const narrowest = splits.toSorted((a, b) => widestLineMeters(a) - widestLineMeters(b))[0]
    if (narrowest !== undefined) choices.push(narrowest)
  }
  return choices.find((lines) => widestLineMeters(lines) <= widthMeters + 1e-9)
}

/**
 * A shop's name as the lines of its sign, whole words in as few lines as fit widthMeters at the smallest letters that
 * read, shortened as signs shorten them only when the full name does not fit. None for a name too long, with a
 * character the letters lack, or with a word Huggle never shows.
 */
/** The name a shop's sign carries: its own, or its English one where the sign letters cannot draw its own. */
export function signName(tags: Readonly<Record<string, string>>): string | undefined {
  return [tags["name"], tags["name:en"]].find((name) => name !== undefined && signLettering(name) !== undefined)
}

export function nameLines(name: string | undefined, widthMeters: number, mostLines: 1 | 2 = 2): string[] | undefined {
  const lettered = name === undefined || UNCARING_WORDS.test(name) ? undefined : signLettering(name)
  if (lettered === undefined || lettered === "") return undefined
  const words = lettered.split(" ")
  // A shortened word stays on the line of the word it ends: BLEECKER ST, never ST at the start of a line.
  const shortened = words.reduce<string[]>((kept, word) => {
    const short = SHORTENED.get(word)
    const last = kept.at(-1)
    return short === undefined || last === undefined ? [...kept, word] : [...kept.slice(0, -1), `${last} ${short}`]
  }, [])
  return linesThatFit(words, widthMeters, mostLines) ?? linesThatFit(shortened, widthMeters, mostLines)
}

/** How wide a shop's front is drawn: as usual, or wider up to the widest for a name that needs it, on one line where it can. */
export function shopfrontWidthFor(name: string | undefined): number {
  const lines = nameLines(name, SHOPFRONT_WIDTH.widest - 2 * SIGN_MARGIN_METERS)
  return lines === undefined ? SHOPFRONT_WIDTH.most : Math.max(SHOPFRONT_WIDTH.most, widestLineMeters(lines) + 2 * SIGN_MARGIN_METERS)
}

/** How tall a ground floor a shopfront along this stretch needs: taller when its name takes two lines. */
export function shopfrontFloorFor(along: readonly [number, number], name: string | undefined): number {
  const lines = nameLines(name, along[1] - along[0] - 2 * SIGN_MARGIN_METERS)
  return (lines?.length ?? 1) > 1 ? SHOPFRONT_FLOOR_METERS.twoLines : SHOPFRONT_FLOOR_METERS.oneLine
}

/**
 * The glass, door, sign board, striped awning and sidewalk props of one shopfront on a ground floor floorTop tall, its
 * sign the shop's name where it fits and its kind's word where it does not. A ground floor tall enough for two lines
 * gets the taller board.
 */
export function shopfrontParts(
  frame: WallFrame,
  along: readonly [number, number],
  floorTop: number,
  look: ShopfrontStyle,
  name: string | undefined
): ShopfrontParts {
  const [start, end] = along
  const tall = floorTop - 0.15 - BOARD_METERS.twoLines >= DOOR_TOP_METERS - 1e-9
  const boardBottom = floorTop - (tall ? BOARD_METERS.twoLines : BOARD_METERS.oneLine) - 0.1
  const doorTop = Math.min(DOOR_TOP_METERS, boardBottom - 0.05)
  const doorStart = end - 0.2 - DOOR_WIDTH_METERS
  // After dark a sign of dark letters is lit from within, and one of light letters shines by them, in neon where it has it.
  const neon = SIGN_NEON[look.sign]
  const lightbox = look.letters === "letterDeep"
  const blocks: WallBlock[] = [
    { frame, along: [start + 0.1, end - 0.1], height: [0, 0.45], out: [0, 0.1], tone: look.board },
    { frame, along: [start + 0.15, doorStart - 0.1], height: [0.35, doorTop + 0.1], out: [0.02, 0.02], tone: look.board },
    { frame, along: [start + 0.25, doorStart - 0.2], height: [0.45, doorTop], out: [0.04, 0.04], tone: "glassShop" },
    { frame, along: [doorStart - 0.1, end - 0.1], height: [0, doorTop + 0.1], out: [0.02, 0.02], tone: look.board },
    { frame, along: [doorStart, end - 0.2], height: [0, doorTop], out: [0.04, 0.04], tone: "door" },
    {
      frame,
      along: [start, end],
      height: [boardBottom, floorTop - 0.1],
      out: [0, 0.22],
      tone: look.board,
      lit: lightbox ? "neonCream" : undefined
    }
  ]
  if (neon !== undefined) {
    blocks.push({
      frame,
      along: [start, end],
      height: [floorTop - NEON_TUBE.thick, floorTop],
      out: [0, NEON_TUBE.out],
      tone: neon
    })
  }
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
  const lines = nameLines(name, end - start - 2 * SIGN_MARGIN_METERS, tall ? 2 : 1)
  const sign: SignPlan = {
    frame,
    along: [start + SIGN_MARGIN_METERS, end - SIGN_MARGIN_METERS],
    height: [boardBottom + 0.1, floorTop - 0.2],
    out: 0.24,
    lines,
    kind: look.sign,
    tone: look.letters,
    lit: lightbox ? undefined : (neon ?? "neonCream")
  }
  const props = look.outside.map((model, index) => {
    const point = onWall(frame, start + ((index + 1) * (end - start)) / (look.outside.length + 1), OUTSIDE_METERS)
    return { model, x: point.x, y: 0, z: point.z, front: frame.outward, scale: 1 }
  })
  const door = { point: onWall(frame, end - 0.2 - DOOR_WIDTH_METERS / 2, 0.6), outward: frame.outward, shop: true }
  const lights = [wallLight(frame, (start + doorStart) / 2, WINDOW_LIGHT.height, WINDOW_LIGHT.out, LIGHT_LOOKS.shopWindow)]
  if (neon !== undefined) lights.push(wallLight(frame, (start + end) / 2, floorTop, NEON_TUBE.lightOut, neonLight(neon)))
  return { blocks, sign, props, door, lights }
}

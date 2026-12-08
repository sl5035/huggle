import type { GroundPoint } from "../geo/projection"
import type { PaintPiece } from "./plan"

/** A drivable street's centre line and half its drawn width. */
export interface StreetLine {
  line: GroundPoint[]
  halfWidth: number
}

// Zebra stripes run along the street, a step past the edge of the street they cross.
const CROSSWALK = { gap: 1, depth: 3.5, stripe: 0.7, spacing: 1.3, edge: 0.6 }
const CENTRE_LINE = { width: 0.4, dash: 3, gap: 3, clear: 1.5 }

/** One way out of a junction: the street it belongs to, and that street's line walked away up to the next junction. */
interface Arm {
  street: StreetLine
  path: GroundPoint[]
}

const keyOf = ({ x, z }: GroundPoint): string => `${x.toFixed(2)},${z.toFixed(2)}`

function lengthOf(line: readonly GroundPoint[]): number {
  let length = 0
  for (let index = 0; index < line.length - 1; index++) {
    const a = line[index] as GroundPoint
    const b = line[index + 1] as GroundPoint
    length += Math.hypot(b.x - a.x, b.z - a.z)
  }
  return length
}

/** The straight pieces of a line between two distances along it, each with its direction. */
function piecesBetween(
  line: readonly GroundPoint[],
  start: number,
  end: number
): { from: GroundPoint; to: GroundPoint; along: GroundPoint }[] {
  const pieces: { from: GroundPoint; to: GroundPoint; along: GroundPoint }[] = []
  let walked = 0
  for (let index = 0; index < line.length - 1 && walked < end; index++) {
    const a = line[index] as GroundPoint
    const b = line[index + 1] as GroundPoint
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length === 0) continue
    const along = { x: (b.x - a.x) / length, z: (b.z - a.z) / length }
    const low = Math.max(start, walked) - walked
    const high = Math.min(end, walked + length) - walked
    if (high > low) {
      pieces.push({
        from: { x: a.x + along.x * low, z: a.z + along.z * low },
        to: { x: a.x + along.x * high, z: a.z + along.z * high },
        along
      })
    }
    walked += length
  }
  return pieces
}

/** A rectangle around a middle point: halfLength along direction, halfWidth across it. */
function rectangle(middle: GroundPoint, along: GroundPoint, halfLength: number, halfWidth: number): PaintPiece["corners"] {
  const corner = (forward: number, side: number): GroundPoint => ({
    x: middle.x + along.x * forward - along.z * side,
    z: middle.z + along.z * forward + along.x * side
  })
  return [corner(-halfLength, -halfWidth), corner(halfLength, -halfWidth), corner(halfLength, halfWidth), corner(-halfLength, halfWidth)]
}

/** Where three or more ways out of the streets meet, by point. */
function junctionsOf(streets: readonly StreetLine[]): Map<string, Arm[]> {
  const armCounts = new Map<string, number>()
  for (const { line } of streets) {
    line.forEach((point, index) => {
      const key = keyOf(point)
      armCounts.set(key, (armCounts.get(key) ?? 0) + (index > 0 ? 1 : 0) + (index < line.length - 1 ? 1 : 0))
    })
  }
  const isJunction = (point: GroundPoint): boolean => (armCounts.get(keyOf(point)) ?? 0) >= 3
  const untilJunction = (path: GroundPoint[]): GroundPoint[] => {
    const next = path.findIndex((point, index) => index > 0 && isJunction(point))
    return next === -1 ? path : path.slice(0, next + 1)
  }
  const junctions = new Map<string, Arm[]>()
  for (const street of streets) {
    street.line.forEach((point, index) => {
      if (!isJunction(point)) return
      const arms = junctions.get(keyOf(point)) ?? []
      if (index > 0) arms.push({ street, path: untilJunction(street.line.slice(0, index + 1).reverse()) })
      if (index < street.line.length - 1) arms.push({ street, path: untilJunction(street.line.slice(index)) })
      junctions.set(keyOf(point), arms)
    })
  }
  return junctions
}

/** How far out from a junction a street's crosswalk begins: past the widest other street that meets it there. */
function crosswalkStart(arms: readonly Arm[], street: StreetLine): number {
  return Math.max(0, ...arms.filter((arm) => arm.street !== street).map((arm) => arm.street.halfWidth)) + CROSSWALK.gap
}

/** Zebra crosswalks on every way out of every junction, and a dashed line down the middle of each street between them. */
export function roadMarkings(streets: readonly StreetLine[]): PaintPiece[] {
  const paint: PaintPiece[] = []
  const junctions = junctionsOf(streets)

  for (const arms of junctions.values()) {
    for (const { street, path } of arms) {
      const start = crosswalkStart(arms, street)
      if (lengthOf(path) < start + CROSSWALK.depth) continue
      const middle = start + CROSSWALK.depth / 2
      const [piece] = piecesBetween(path, middle, Number.POSITIVE_INFINITY)
      if (piece === undefined) continue
      const across = street.halfWidth * 2 - CROSSWALK.edge * 2
      const stripes = Math.floor((across - CROSSWALK.stripe) / CROSSWALK.spacing) + 1
      for (let stripe = 0; stripe < stripes; stripe++) {
        const side = (stripe - (stripes - 1) / 2) * CROSSWALK.spacing
        const centre = { x: piece.from.x - piece.along.z * side, z: piece.from.z + piece.along.x * side }
        paint.push({ corners: rectangle(centre, piece.along, CROSSWALK.depth / 2, CROSSWALK.stripe / 2), tone: "paintWhite" })
      }
    }
  }

  for (const street of streets) {
    const crossings: [number, number][] = []
    let walked = 0
    street.line.forEach((point, index) => {
      if (index > 0) {
        const before = street.line[index - 1] as GroundPoint
        walked += Math.hypot(point.x - before.x, point.z - before.z)
      }
      const arms = junctions.get(keyOf(point))
      if (arms === undefined) return
      const clear = crosswalkStart(arms, street) + CROSSWALK.depth + CENTRE_LINE.clear
      crossings.push([walked - clear, walked + clear])
    })
    for (let start = 0; start + CENTRE_LINE.dash <= walked; start += CENTRE_LINE.dash + CENTRE_LINE.gap) {
      const end = start + CENTRE_LINE.dash
      if (crossings.some(([low, high]) => start < high && end > low)) continue
      for (const { from, to, along } of piecesBetween(street.line, start, end)) {
        const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
        const halfLength = Math.hypot(to.x - from.x, to.z - from.z) / 2
        paint.push({ corners: rectangle(middle, along, halfLength, CENTRE_LINE.width / 2), tone: "paintYellow" })
      }
    }
  }
  return paint
}

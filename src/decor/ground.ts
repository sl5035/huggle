import type { GroundPoint } from "../geo/projection"
import type { PropPlacement, WallFrame } from "./plan"

/** A 32-bit FNV-1a hash of an id, so whatever is chosen for a feature stays the same from run to run. */
export function seedOf(id: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193)
  }
  return hash >>> 0
}

/** Twice the signed area with east and north as the axes: positive when the ring runs counter-clockwise on a map. */
export function twiceSignedArea(ring: readonly GroundPoint[]): number {
  let sum = 0
  for (let index = 0; index < ring.length - 1; index++) {
    const a = ring[index] as GroundPoint
    const b = ring[index + 1] as GroundPoint
    sum += a.x * -b.z - b.x * -a.z
  }
  return sum
}

/**
 * The walls along a closed ring, each facing away from the solid the ring outlines (out of a building, into a
 * courtyard) and running left to right as seen from outside, so whatever is written on it reads the right way.
 */
export function wallFrames(ring: readonly GroundPoint[], isHole: boolean): WallFrame[] {
  // Walking a counter-clockwise outline, the outside is on the right; a hole has the solid on its other side.
  const outsideOnRight = twiceSignedArea(ring) > 0 !== isHole
  const frames: WallFrame[] = []
  for (let index = 0; index < ring.length - 1; index++) {
    const start = ring[index] as GroundPoint
    const end = ring[index + 1] as GroundPoint
    const [from, to] = outsideOnRight ? [start, end] : [end, start]
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    if (length === 0) continue
    const along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length }
    frames.push({ from, to, length, along, outward: { x: -along.z, z: along.x } })
  }
  return frames
}

/**
 * A ring with each edge moved in, square to itself, by offsetOf(from, to) metres, and each corner where its two moved
 * edges meet; undefined when this would turn it inside out, bend too sharply to follow, or take over half its area.
 */
export function pullBack(
  ring: readonly GroundPoint[],
  isHole: boolean,
  offsetOf: (from: GroundPoint, to: GroundPoint) => number
): GroundPoint[] | undefined {
  const count = ring.length - 1
  const outsideOnRight = twiceSignedArea(ring) > 0 !== isHole
  const edges = Array.from({ length: count }, (_, index) => {
    const from = ring[index] as GroundPoint
    const to = ring[index + 1] as GroundPoint
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    if (length === 0) return { outward: { x: 0, z: 0 }, offset: 0 }
    const along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length }
    return { outward: outsideOnRight ? { x: -along.z, z: along.x } : { x: along.z, z: -along.x }, offset: offsetOf(from, to) }
  })
  if (edges.every(({ offset }) => offset === 0)) return [...ring]

  const pulled: GroundPoint[] = []
  for (let index = 0; index < count; index++) {
    const point = ring[index] as GroundPoint
    const before = edges[(index + count - 1) % count]
    const after = edges[index]
    if (before === undefined || after === undefined) return undefined
    const most = Math.max(before.offset, after.offset)
    const [n1, n2, d1, d2] = [before.outward, after.outward, before.offset, after.offset]
    // Where the two moved edges cross; nearly in line, step back along their shared direction instead.
    const determinant = n1.x * n2.z - n1.z * n2.x
    let shift: GroundPoint
    if (Math.abs(determinant) > 0.05) {
      shift = { x: (-d1 * n2.z + d2 * n1.z) / determinant, z: (-d2 * n1.x + d1 * n2.x) / determinant }
    } else {
      const sum = { x: n1.x + n2.x, z: n1.z + n2.z }
      const length = Math.hypot(sum.x, sum.z)
      shift = length < 0.1 ? { x: 0, z: 0 } : { x: (-most * sum.x) / length, z: (-most * sum.z) / length }
    }
    if (Math.hypot(shift.x, shift.z) > 3 * most) return undefined
    pulled.push({ x: point.x + shift.x, z: point.z + shift.z })
  }
  pulled.push({ ...(pulled[0] as GroundPoint) })

  // Each edge must still run the way it did, and the ring must keep at least half its area.
  for (let index = 0; index < count; index++) {
    const [a, b, c, d] = [ring[index], ring[index + 1], pulled[index], pulled[index + 1]] as GroundPoint[]
    if (a === undefined || b === undefined || c === undefined || d === undefined) return undefined
    if ((b.x - a.x) * (d.x - c.x) + (b.z - a.z) * (d.z - c.z) < 0) return undefined
  }
  const area = twiceSignedArea(ring)
  const pulledArea = twiceSignedArea(pulled)
  return Math.sign(pulledArea) === Math.sign(area) && Math.abs(pulledArea) >= Math.abs(area) / 2 ? pulled : undefined
}

/** The point on a wall at distance along from its start, moved out from its face. */
export function onWall(frame: WallFrame, along: number, out = 0): GroundPoint {
  return {
    x: frame.from.x + frame.along.x * along + frame.outward.x * out,
    z: frame.from.z + frame.along.z * along + frame.outward.z * out
  }
}

/** A direction in a placed model's own x and z as one on the ground: its right is up crossed with its front. */
export function fromProp({ front }: PropPlacement, x: number, z: number): GroundPoint {
  return { x: front.z * x + front.x * z, z: -front.x * x + front.z * z }
}

/** A point in a placed model's own metres as one in the scene: turned to its front and scaled with it. */
export function onProp(prop: PropPlacement, at: readonly [number, number, number]): { x: number; y: number; z: number } {
  const turned = fromProp(prop, at[0], at[2])
  return { x: prop.x + turned.x * prop.scale, y: prop.y + at[1] * prop.scale, z: prop.z + turned.z * prop.scale }
}

/** Even-odd test against one closed ring. */
export function pointInRing(point: GroundPoint, ring: readonly GroundPoint[]): boolean {
  let inside = false
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const a = ring[index] as GroundPoint
    const b = ring[previous] as GroundPoint
    if (a.z > point.z !== b.z > point.z && point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x) inside = !inside
  }
  return inside
}

/** Inside the outline and outside every hole. */
export function pointInRings(point: GroundPoint, rings: readonly (readonly GroundPoint[])[]): boolean {
  const [outer, ...holes] = rings
  return outer !== undefined && pointInRing(point, outer) && !holes.some((hole) => pointInRing(point, hole))
}

export interface SegmentDistance {
  distance: number
  /** The nearest point on the segment. */
  point: GroundPoint
}

export function distanceToSegment(point: GroundPoint, a: GroundPoint, b: GroundPoint): SegmentDistance {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const lengthSquared = dx * dx + dz * dz
  const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared))
  const nearest = { x: a.x + dx * t, z: a.z + dz * t }
  return { distance: Math.hypot(point.x - nearest.x, point.z - nearest.z), point: nearest }
}

/** The shortest distance from a point to the edges of closed rings. */
export function distanceToRings(point: GroundPoint, rings: readonly (readonly GroundPoint[])[]): number {
  let shortest = Number.POSITIVE_INFINITY
  for (const ring of rings) {
    for (let index = 0; index < ring.length - 1; index++) {
      shortest = Math.min(shortest, distanceToSegment(point, ring[index] as GroundPoint, ring[index + 1] as GroundPoint).distance)
    }
  }
  return shortest
}

/** Items bucketed by the square cells of the ground they cover, to find what is near a point without looking at everything. */
export interface Grid<T> {
  add(item: T, min: GroundPoint, max: GroundPoint): void
  near(point: GroundPoint, radius: number): T[]
}

export function createGrid<T>(cellMeters: number): Grid<T> {
  const cells = new Map<string, T[]>()
  const cellOf = (value: number): number => Math.floor(value / cellMeters)
  return {
    add(item, min, max) {
      for (let x = cellOf(min.x); x <= cellOf(max.x); x++) {
        for (let z = cellOf(min.z); z <= cellOf(max.z); z++) {
          const key = `${x},${z}`
          const cell = cells.get(key)
          if (cell === undefined) cells.set(key, [item])
          else cell.push(item)
        }
      }
    },
    near(point, radius) {
      const found = new Set<T>()
      for (let x = cellOf(point.x - radius); x <= cellOf(point.x + radius); x++) {
        for (let z = cellOf(point.z - radius); z <= cellOf(point.z + radius); z++) {
          for (const item of cells.get(`${x},${z}`) ?? []) found.add(item)
        }
      }
      return [...found]
    }
  }
}

/** The smallest rectangle of the ground holding every point. */
export function extentOf(points: readonly GroundPoint[]): { min: GroundPoint; max: GroundPoint } {
  const xs = points.map((point) => point.x)
  const zs = points.map((point) => point.z)
  return { min: { x: Math.min(...xs), z: Math.min(...zs) }, max: { x: Math.max(...xs), z: Math.max(...zs) } }
}

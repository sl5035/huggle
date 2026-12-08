import earcut from "earcut"
import type { GroundPoint } from "../geo/projection"
import type { LinearColor } from "./color"
import type { TriangleBuilder, Vec3 } from "./triangles"

const UP: Vec3 = [0, 1, 0]
const JOINT_SIDES = 8

/** Twice the signed area with east and north as the axes: positive when the ring runs counter-clockwise on a map. */
function twiceSignedArea(ring: readonly GroundPoint[]): number {
  let sum = 0
  for (let index = 0; index < ring.length - 1; index++) {
    const a = ring[index] as GroundPoint
    const b = ring[index + 1] as GroundPoint
    sum += a.x * -b.z - b.x * -a.z
  }
  return sum
}

/** The ring running counter-clockwise on a map for an outline, clockwise for a hole. */
function oriented(ring: readonly GroundPoint[], isHole: boolean): GroundPoint[] {
  const counterClockwise = twiceSignedArea(ring) > 0
  return counterClockwise === isHole ? [...ring].reverse() : [...ring]
}

/** A flat polygon with holes at height y, facing up. Rings are closed: the last point repeats the first. */
export function addFlatPolygon(builder: TriangleBuilder, rings: readonly (readonly GroundPoint[])[], y: number, color: LinearColor): void {
  const flat: number[] = []
  const holeStarts: number[] = []
  rings.forEach((ring, index) => {
    if (index > 0) holeStarts.push(flat.length / 2)
    for (const point of ring.slice(0, -1)) flat.push(point.x, point.z)
  })
  const indices = earcut(flat, holeStarts, 2)
  const corner = (index: number): Vec3 => [flat[index * 2] ?? 0, y, flat[index * 2 + 1] ?? 0]
  for (let index = 0; index < indices.length; index += 3) {
    builder.add(corner(indices[index] ?? 0), corner(indices[index + 1] ?? 0), corner(indices[index + 2] ?? 0), UP, color)
  }
}

/** Walls from bottom to top along a closed ring, each facing out of the solid the ring outlines. */
function addWalls(
  builder: TriangleBuilder,
  ring: readonly GroundPoint[],
  isHole: boolean,
  bottom: number,
  top: number,
  color: LinearColor
): void {
  const points = oriented(ring, isHole)
  for (let corner = 0; corner < points.length - 1; corner++) {
    const p = points[corner] as GroundPoint
    const q = points[corner + 1] as GroundPoint
    const east = q.x - p.x
    const north = p.z - q.z
    const length = Math.hypot(east, north)
    if (length === 0) continue
    // For a ring running counter-clockwise on a map, the outside is on the right of each edge.
    const normal: Vec3 = [north / length, 0, east / length]
    builder.add([p.x, bottom, p.z], [q.x, bottom, q.z], [q.x, top, q.z], normal, color)
    builder.add([p.x, bottom, p.z], [q.x, top, q.z], [p.x, top, p.z], normal, color)
  }
}

/** Walls from the ground to heightMeters along every ring, and a flat roof. */
export function addExtrudedPolygon(
  builder: TriangleBuilder,
  rings: readonly (readonly GroundPoint[])[],
  heightMeters: number,
  wallColor: LinearColor,
  roofColor: LinearColor
): void {
  rings.forEach((ring, index) => addWalls(builder, ring, index > 0, 0, heightMeters, wallColor))
  addFlatPolygon(builder, rings, heightMeters, roofColor)
}

/** A flat band widthMeters wide along a line at height y, with a round joint at every point so bends leave no gaps. */
export function addRibbon(
  builder: TriangleBuilder,
  line: readonly GroundPoint[],
  widthMeters: number,
  y: number,
  color: LinearColor
): void {
  const half = widthMeters / 2
  for (let index = 0; index < line.length - 1; index++) {
    const p = line[index] as GroundPoint
    const q = line[index + 1] as GroundPoint
    const length = Math.hypot(q.x - p.x, q.z - p.z)
    if (length === 0) continue
    const sideX = (-(q.z - p.z) / length) * half
    const sideZ = ((q.x - p.x) / length) * half
    const corners: Vec3[] = [
      [p.x + sideX, y, p.z + sideZ],
      [q.x + sideX, y, q.z + sideZ],
      [q.x - sideX, y, q.z - sideZ],
      [p.x - sideX, y, p.z - sideZ]
    ]
    builder.add(corners[0] as Vec3, corners[1] as Vec3, corners[2] as Vec3, UP, color)
    builder.add(corners[0] as Vec3, corners[2] as Vec3, corners[3] as Vec3, UP, color)
  }
  for (const point of line) {
    for (let side = 0; side < JOINT_SIDES; side++) {
      const from = (side / JOINT_SIDES) * Math.PI * 2
      const to = ((side + 1) / JOINT_SIDES) * Math.PI * 2
      builder.add(
        [point.x, y, point.z],
        [point.x + Math.cos(from) * half, y, point.z + Math.sin(from) * half],
        [point.x + Math.cos(to) * half, y, point.z + Math.sin(to) * half],
        UP,
        color
      )
    }
  }
}

/** A box from y = bottom to y = top over a rectangle of the ground, with its own colour for the top. */
export function addSlab(
  builder: TriangleBuilder,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  bottom: number,
  top: number,
  topColor: LinearColor,
  sideColor: LinearColor
): void {
  const { minX, maxX, minZ, maxZ } = bounds
  const ring: GroundPoint[] = [
    { x: minX, z: maxZ },
    { x: maxX, z: maxZ },
    { x: maxX, z: minZ },
    { x: minX, z: minZ },
    { x: minX, z: maxZ }
  ]
  addFlatPolygon(builder, [ring], top, topColor)
  addWalls(builder, ring, false, bottom, top, sideColor)
}

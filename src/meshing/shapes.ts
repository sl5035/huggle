import earcut from "earcut"
import { columnsOf, GLYPH_HEIGHT, GLYPH_WIDTH, GLYPHS, LETTER_PIXEL_METERS, rowsOf } from "../art/font"
import type { Model } from "../art/models"
import type { ToneName } from "../art/tones"
import { wallFrames } from "../decor/ground"
import type { PitchedRoof, PropPlacement, SignPlan, WallBlock, WallFrame } from "../decor/plan"
import type { GroundPoint } from "../geo/projection"
import type { SurfaceColor } from "./color"
import type { TriangleBuilder, Vec3 } from "./triangles"

const UP: Vec3 = [0, 1, 0]
const JOINT_SIDES = 8

/** A flat polygon with holes at height y, facing up. Rings are closed: the last point repeats the first. */
export function addFlatPolygon(builder: TriangleBuilder, rings: readonly (readonly GroundPoint[])[], y: number, color: SurfaceColor): void {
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

function addQuad(builder: TriangleBuilder, a: Vec3, b: Vec3, c: Vec3, d: Vec3, normal: Vec3, color: SurfaceColor): void {
  builder.add(a, b, c, normal, color)
  builder.add(a, c, d, normal, color)
}

/**
 * A pitched roof whose slopes meet the walls' tops at base and run on past them to the eaves: a ridge with sloped ends
 * when it is hipped, or with upright gables in gableColor when it is not.
 */
export function addPitchedRoof(
  builder: TriangleBuilder,
  roof: PitchedRoof,
  base: number,
  color: SurfaceColor,
  gableColor: SurfaceColor
): void {
  const { centre, along, halfLength, halfWidth, rise, eave } = roof
  const at = (forward: number, side: number, y: number): Vec3 => [
    centre.x + along.x * forward - along.z * side,
    y,
    centre.z + along.z * forward + along.x * side
  ]
  const slope = (x: number, z: number): Vec3 => {
    const length = Math.hypot(x * rise, halfWidth, z * rise)
    return [(x * rise) / length, halfWidth / length, (z * rise) / length]
  }
  const top = base + rise
  const low = base - (rise / halfWidth) * eave
  const [outLength, outWidth] = [halfLength + eave, halfWidth + eave]
  const ridge = roof.hip ? Math.max(0, halfLength - halfWidth) : outLength
  for (const side of [1, -1]) {
    const normal = slope(-along.z * side, along.x * side)
    addQuad(
      builder,
      at(-outLength, outWidth * side, low),
      at(outLength, outWidth * side, low),
      at(ridge, 0, top),
      at(-ridge, 0, top),
      normal,
      color
    )
  }
  for (const end of [1, -1]) {
    if (roof.hip) {
      const normal = slope(along.x * end, along.z * end)
      builder.add(at(outLength * end, -outWidth, low), at(outLength * end, outWidth, low), at(ridge * end, 0, top), normal, color)
    } else {
      const normal: Vec3 = [along.x * end, 0, along.z * end]
      builder.add(
        at(halfLength * end, -halfWidth, base),
        at(halfLength * end, halfWidth, base),
        at(halfLength * end, 0, top),
        normal,
        gableColor
      )
    }
  }
}

/** The part of a wall from bottom to top, facing out. */
export function addWall(builder: TriangleBuilder, frame: WallFrame, bottom: number, top: number, color: SurfaceColor): void {
  const normal: Vec3 = [frame.outward.x, 0, frame.outward.z]
  addQuad(
    builder,
    [frame.from.x, bottom, frame.from.z],
    [frame.to.x, bottom, frame.to.z],
    [frame.to.x, top, frame.to.z],
    [frame.from.x, top, frame.from.z],
    normal,
    color
  )
}

interface Axes {
  origin: Vec3
  u: Vec3
  w: Vec3
}

/**
 * A box spanning u0..u1 along axes.u, v0..v1 up, and w0..w1 along axes.w, with every face but its bottom, which the
 * camera never sees, and its back when that is pressed to a wall. With no depth along w it is a flat panel facing w.
 */
function addBox(
  builder: TriangleBuilder,
  { origin, u, w }: Axes,
  [u0, u1]: readonly [number, number],
  [v0, v1]: readonly [number, number],
  [w0, w1]: readonly [number, number],
  color: SurfaceColor,
  backAgainstWall = false
): void {
  const at = (a: number, v: number, c: number): Vec3 => [origin[0] + u[0] * a + w[0] * c, origin[1] + v, origin[2] + u[2] * a + w[2] * c]
  // A scaled model's axes are longer than a metre; its normals are not.
  const uLength = Math.hypot(u[0], u[2])
  const wLength = Math.hypot(w[0], w[2])
  const front: Vec3 = [w[0] / wLength, 0, w[2] / wLength]
  const right: Vec3 = [u[0] / uLength, 0, u[2] / uLength]
  addQuad(builder, at(u0, v0, w1), at(u1, v0, w1), at(u1, v1, w1), at(u0, v1, w1), front, color)
  if (w0 === w1) return
  if (!backAgainstWall) addQuad(builder, at(u0, v0, w0), at(u1, v0, w0), at(u1, v1, w0), at(u0, v1, w0), [-front[0], 0, -front[2]], color)
  addQuad(builder, at(u1, v0, w0), at(u1, v0, w1), at(u1, v1, w1), at(u1, v1, w0), right, color)
  addQuad(builder, at(u0, v0, w0), at(u0, v0, w1), at(u0, v1, w1), at(u0, v1, w0), [-right[0], 0, -right[2]], color)
  addQuad(builder, at(u0, v1, w0), at(u1, v1, w0), at(u1, v1, w1), at(u0, v1, w1), UP, color)
}

function wallAxes(frame: WallFrame): Axes {
  return { origin: [frame.from.x, 0, frame.from.z], u: [frame.along.x, 0, frame.along.z], w: [frame.outward.x, 0, frame.outward.z] }
}

export function addBlock(builder: TriangleBuilder, block: WallBlock, color: SurfaceColor): void {
  addBox(builder, wallAxes(block.frame), block.along, block.height, block.out, color, block.out[0] === 0)
}

/** A model at its placement: turned to face its front, scaled about its base. */
export function addModel(
  builder: TriangleBuilder,
  placement: PropPlacement,
  model: Model,
  colorOf: (tone: ToneName) => SurfaceColor
): void {
  const { front, scale } = placement
  // The model's right, seen from in front of it, is up crossed with its front.
  const axes: Axes = {
    origin: [placement.x, placement.y, placement.z],
    u: [front.z * scale, 0, -front.x * scale],
    w: [front.x * scale, 0, front.z * scale]
  }
  for (const { from, to, tone } of model) {
    addBox(builder, axes, [from[0], to[0]], [from[1] * scale, to[1] * scale], [from[2], to[2]], colorOf(tone))
  }
}

/** A sign's lines in pixel letters on its board, each centred, as large as all fit; too small to read, and the board stays blank. */
export function addSign(builder: TriangleBuilder, sign: SignPlan, lines: readonly string[], color: SurfaceColor): void {
  const width = sign.along[1] - sign.along[0]
  const height = sign.height[1] - sign.height[0]
  const columns = Math.max(...lines.map(columnsOf))
  const rows = rowsOf(lines.length)
  const pixel = Math.min(LETTER_PIXEL_METERS.most, height / rows, width / columns)
  if (pixel < LETTER_PIXEL_METERS.least - 1e-9 || columns <= 0) return
  const top = sign.height[1] - (height - rows * pixel) / 2
  const axes = wallAxes(sign.frame)
  for (const [lineIndex, line] of lines.entries()) {
    const left = sign.along[0] + (width - columnsOf(line) * pixel) / 2
    const lineTop = top - (rowsOf(lineIndex + 1) - GLYPH_HEIGHT) * pixel
    for (const [index, letter] of [...line].entries()) {
      for (const [rowIndex, row] of (GLYPHS[letter] ?? []).entries()) {
        // Each run of lit pixels in a row is one panel.
        for (const run of row.matchAll(/#+/g)) {
          const start = left + (index * (GLYPH_WIDTH + 1) + run.index) * pixel
          const v1 = lineTop - rowIndex * pixel
          addBox(builder, axes, [start, start + run[0].length * pixel], [v1 - pixel, v1], [sign.out, sign.out], color)
        }
      }
    }
  }
}

/** A flat band widthMeters wide along a line at height y, with a round joint at every point so bends leave no gaps. */
export function addRibbon(
  builder: TriangleBuilder,
  line: readonly GroundPoint[],
  widthMeters: number,
  y: number,
  color: SurfaceColor
): void {
  const half = widthMeters / 2
  for (let index = 0; index < line.length - 1; index++) {
    const p = line[index] as GroundPoint
    const q = line[index + 1] as GroundPoint
    const length = Math.hypot(q.x - p.x, q.z - p.z)
    if (length === 0) continue
    const sideX = (-(q.z - p.z) / length) * half
    const sideZ = ((q.x - p.x) / length) * half
    addQuad(
      builder,
      [p.x + sideX, y, p.z + sideZ],
      [q.x + sideX, y, q.z + sideZ],
      [q.x - sideX, y, q.z - sideZ],
      [p.x - sideX, y, p.z - sideZ],
      UP,
      color
    )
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
  topColor: SurfaceColor,
  sideColor: SurfaceColor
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
  for (const frame of wallFrames(ring, false)) addWall(builder, frame, bottom, top, sideColor)
}

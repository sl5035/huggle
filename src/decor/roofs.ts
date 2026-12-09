import type { ToneName } from "../art/tones"
import type { GroundPoint } from "../geo/projection"
import { pullBack, twiceSignedArea, wallFrames } from "./ground"
import type { PitchedRoof, RoofPiece, WallPiece } from "./plan"

const EAVE_METERS = 0.35
/** A roof rises this much for each metre from its eave to its ridge, a little steeper than most, so it reads as a roof. */
const RISE_PER_METER = 0.6
const MOST_RISE_METERS = 3.2
/** An outline must fill this share of the rectangle around it to take a pitched roof. */
const LEAST_FILL = 0.88
const NARROWEST_METERS = 2.5
const WIDEST_METERS = 16
/** A flat roof lies this far below the top of its walls, behind a parapet this thick. */
export const PARAPET = { drop: 0.45, thick: 0.3 }

/** A flat roof as drawn: its pieces, and the outline and height of the roof itself, where what lives on it stands. */
export interface FlatRoof {
  roofs: RoofPiece[]
  walls: WallPiece[]
  rings: GroundPoint[][]
  height: number
}

/**
 * A flat roof sunk behind a parapet in the walls' colour, with the parapet's top and inner faces, or a plain roof at
 * the top of the walls where the outline is too small or too sharp to step in from.
 */
export function flatRoofOver(rings: readonly GroundPoint[][], height: number, tone: ToneName, wallTone: ToneName): FlatRoof {
  const plain: FlatRoof = { roofs: [{ rings: [...rings], height, tone }], walls: [], rings: [...rings], height }
  if (height < 2 * PARAPET.drop) return plain
  const sunk: GroundPoint[][] = []
  for (const [index, ring] of rings.entries()) {
    const stepped = pullBack(ring, index > 0, () => PARAPET.thick)
    if (stepped === undefined) return plain
    sunk.push(stepped)
  }
  const low = height - PARAPET.drop
  const roofs: RoofPiece[] = [{ rings: sunk, height: low, tone }]
  const walls: WallPiece[] = []
  for (const [index, ring] of rings.entries()) {
    const stepped = sunk[index] as GroundPoint[]
    // The parapet's top lies between each ring and its step in: round the outline, and round every courtyard.
    roofs.push({ rings: index === 0 ? [ring, stepped] : [stepped, ring], height, tone: wallTone })
    // Its inner faces look in over the roof, away from the street and from the courtyards.
    for (const frame of wallFrames(stepped, index === 0)) walls.push({ frame, bottom: low, top: height, tone: wallTone })
  }
  return { roofs, walls, rings: sunk, height: low }
}

/**
 * A pitched roof over an outline that nearly fills a rectangle no wider than a house, its ridge along the rectangle's
 * longer side; undefined for any other outline, which keeps its flat roof.
 */
export function pitchedRoofOver(outer: readonly GroundPoint[], hip: boolean, gableTone: ToneName): PitchedRoof | undefined {
  const [first] = outer
  if (first === undefined) return undefined
  let direction: GroundPoint | undefined
  let longest = 0
  for (let index = 0; index < outer.length - 1; index++) {
    const [from, to] = [outer[index], outer[index + 1]] as [GroundPoint, GroundPoint]
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    if (length > longest) {
      longest = length
      direction = { x: (to.x - from.x) / length, z: (to.z - from.z) / length }
    }
  }
  if (direction === undefined) return undefined
  const across = { x: -direction.z, z: direction.x }
  let [minU, maxU, minV, maxV] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const point of outer) {
    const [dx, dz] = [point.x - first.x, point.z - first.z]
    const u = dx * direction.x + dz * direction.z
    const v = dx * across.x + dz * across.z
    ;[minU, maxU, minV, maxV] = [Math.min(minU, u), Math.max(maxU, u), Math.min(minV, v), Math.max(maxV, v)]
  }
  const [length, width] = [maxU - minU, maxV - minV]
  const narrow = Math.min(length, width)
  if (narrow < NARROWEST_METERS || narrow > WIDEST_METERS || Math.abs(twiceSignedArea(outer)) / 2 < LEAST_FILL * length * width) {
    return undefined
  }
  const [middleU, middleV] = [(minU + maxU) / 2, (minV + maxV) / 2]
  const centre = { x: first.x + direction.x * middleU + across.x * middleV, z: first.z + direction.z * middleU + across.z * middleV }
  const ridgeAlongLongest = length >= width
  return {
    centre,
    along: ridgeAlongLongest ? direction : across,
    halfLength: Math.max(length, width) / 2,
    halfWidth: narrow / 2,
    rise: Math.min(MOST_RISE_METERS, (RISE_PER_METER * narrow) / 2),
    eave: EAVE_METERS,
    hip,
    gableTone
  }
}

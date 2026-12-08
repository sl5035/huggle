import type { ModelName } from "../art/models"
import type { ToneName } from "../art/tones"
import type { GroundPoint } from "../geo/projection"
import type { SignKind } from "./shopfronts"

/** One straight wall on the ground, with unit vectors along it (left to right, seen from outside) and out of the solid it bounds. */
export interface WallFrame {
  from: GroundPoint
  to: GroundPoint
  length: number
  along: GroundPoint
  outward: GroundPoint
}

/** A wall drawn from bottom to top; where a neighbour stands against it, the hidden part is left out. */
export interface WallPiece {
  frame: WallFrame
  bottom: number
  top: number
  tone: ToneName
}

/**
 * A box set against a wall, in metres: along it from its start, up from the ground, and out from its face
 * (negative is inside). A box with no depth is a flat panel on the wall.
 */
export interface WallBlock {
  frame: WallFrame
  along: readonly [number, number]
  height: readonly [number, number]
  out: readonly [number, number]
  tone: ToneName
}

export interface RoofPiece {
  rings: GroundPoint[][]
  height: number
  tone: ToneName
}

/** A model with its base at (x, y, z) and its front toward front, a unit vector on the ground. */
export interface PropPlacement {
  model: ModelName
  x: number
  y: number
  z: number
  front: GroundPoint
  scale: number
}

/** The face of a sign board, where the shop's word is written in letters of the given tone. */
export interface SignPlan {
  frame: WallFrame
  along: readonly [number, number]
  height: readonly [number, number]
  out: number
  kind: SignKind
  tone: ToneName
}

/** Paint on the road: a flat four-sided patch, its corners in order around it. */
export interface PaintPiece {
  corners: readonly [GroundPoint, GroundPoint, GroundPoint, GroundPoint]
  tone: ToneName
}

/** Everything the decoration rules put on the map, as plain data for the meshing to draw. */
export interface CityPlan {
  walls: WallPiece[]
  roofs: RoofPiece[]
  blocks: WallBlock[]
  props: PropPlacement[]
  signs: SignPlan[]
  paint: PaintPiece[]
}

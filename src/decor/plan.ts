import type { LightLook } from "../art/lights"
import type { ModelName } from "../art/models"
import type { NeonTone, ToneName } from "../art/tones"
import type { GroundPoint } from "../geo/projection"
import type { StreetNetwork } from "./network"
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
  /** The neon colour it shines in after dark as a lit sign does, whatever its tone by day. */
  lit?: NeonTone
}

/**
 * A pitched roof on walls standing on a rectangle: its middle, a unit vector along its ridge, half the walls' length and
 * width, how far the ridge rises over them and the eaves reach past them, and whether its ends are hipped or gables.
 */
export interface PitchedRoof {
  centre: GroundPoint
  along: GroundPoint
  halfLength: number
  halfWidth: number
  rise: number
  eave: number
  hip: boolean
  /** The colour of a gable end: the wall's own. */
  gableTone: ToneName
}

/** A roof over rings at a height: flat, or pitched over the rectangle the rings nearly fill. */
export interface RoofPiece {
  rings: GroundPoint[][]
  height: number
  tone: ToneName
  pitch?: PitchedRoof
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

/** The face of a sign board, where the shop's name, or else its kind's word, is written in letters of the given tone. */
export interface SignPlan {
  frame: WallFrame
  along: readonly [number, number]
  height: readonly [number, number]
  out: number
  /** The shop's own name in sign letters, a line each. */
  lines?: readonly string[]
  kind: SignKind
  tone: ToneName
  /** The neon colour its letters shine in after dark. */
  lit?: NeonTone
}

/** A light hung at a point, shining on what is near it after dark. */
export interface LightPlan {
  x: number
  y: number
  z: number
  look: LightLook
}

/** Paint on the road: a flat four-sided patch, its corners in order around it. */
export interface PaintPiece {
  corners: readonly [GroundPoint, GroundPoint, GroundPoint, GroundPoint]
  tone: ToneName
}

/** A door people come and go by: the spot on the ground just outside it, and the way it faces. */
export interface Doorway {
  point: GroundPoint
  outward: GroundPoint
  shop: boolean
}

/** Someone who stays where they are: sitting at a table, standing about on a roof deck, minding a stall. */
export interface Idler {
  x: number
  /** Their feet, or sitting, their seat. */
  y: number
  z: number
  facing: GroundPoint
  sits: boolean
}

/** A fountain: the middle of its water, how far the water reaches from there, and how high its jet plays. */
export interface Fountain {
  x: number
  z: number
  radius: number
  jetMeters: number
}

/** The top step of a stoop, where a cat might sit in the sun. */
export interface Stoop {
  point: GroundPoint
  height: number
  outward: GroundPoint
}

/** A flag on a pole out of a wall: the pole's foot at the wall, the way it points, its height, and the flag's colour. */
export interface FlagPole {
  base: GroundPoint
  outward: GroundPoint
  height: number
  tone: ToneName
}

/** What the life of the streets needs from the plan: where to walk and drive, and where people, pets and steam gather. */
export interface TownPlan {
  network: StreetNetwork
  doors: Doorway[]
  stoops: Stoop[]
  flags: FlagPole[]
  idlers: Idler[]
  fountains: Fountain[]
  benches: PropPlacement[]
  vents: PropPlacement[]
  laundry: PropPlacement[]
}

/** Everything the decoration rules put on the map, as plain data for the meshing to draw. */
export interface CityPlan {
  walls: WallPiece[]
  roofs: RoofPiece[]
  blocks: WallBlock[]
  props: PropPlacement[]
  signs: SignPlan[]
  paint: PaintPiece[]
  lights: LightPlan[]
  /** Not drawn by the meshing: handed to the life of the streets. */
  town: TownPlan
}

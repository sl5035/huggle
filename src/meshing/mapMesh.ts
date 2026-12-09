import { MODELS } from "../art/models"
import { PALETTE } from "../art/palette"
import { NIGHT_LIGHTS, TONES, type ToneName } from "../art/tones"
import type { CityPlan } from "../decor/plan"
import type { SignKind } from "../decor/shopfronts"
import { isPath, roadWidth } from "../decor/street"
import { createProjection, type GroundPoint, type LonLat } from "../geo/projection"
import type { MapArea } from "../map/schema"
import { createRandom } from "../platform/random"
import { LAMP_GLOW, linearColor, type SurfaceColor, windowGlow } from "./color"
import { addBlock, addFlatPolygon, addModel, addPitchedRoof, addRibbon, addSign, addSlab, addWall } from "./shapes"
import { createChunkedBuilder, type MeshArrays } from "./triangles"

/** A rectangle of the ground in scene metres. */
export interface GroundBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface MapMesh {
  /** The map in square cells of the ground, so the renderer can skip the ones out of view. */
  chunks: MeshArrays[]
  /** The area the data covers; the plate under it reaches a little further. */
  bounds: GroundBounds
}

/** The words the shop signs say, by kind: user-facing text, handed in by whoever holds it. */
export type SignWords = Readonly<Record<SignKind, string>>

const CHUNK_METERS = 100
/** Which windows are lit is the same on every run. */
const WINDOWS_SEED = 7
const PLATE_MARGIN_METERS = 30
const PLATE_DEPTH_METERS = 8

// Each kind of ground sits a few centimetres above the last, so where they overlap the right one shows.
const LAYER_HEIGHT_METERS = { park: 0.02, plaza: 0.03, water: 0.04, path: 0.05, pedestrian: 0.055, road: 0.06, paint: 0.07 } as const

const COLORS = {
  ground: linearColor(PALETTE.sidewalkSand),
  plateSide: linearColor(PALETTE.warmBrick, PALETTE.shadowPurple, 0.55),
  road: linearColor(PALETTE.road),
  path: linearColor(PALETTE.cream, PALETTE.sidewalkSand, 0.35),
  plaza: linearColor(PALETTE.sidewalkSand, PALETTE.cream, 0.45),
  park: linearColor(PALETTE.parkGreen),
  water: linearColor(PALETTE.water)
}

/**
 * Every feature of an area, decorated by its plan, as flat-shaded triangles on a plate of ground slightly larger than the
 * area, in metres from origin.
 */
export function buildMapMesh(area: MapArea, plan: CityPlan, signWords: SignWords, origin: LonLat): MapMesh {
  const projection = createProjection(origin)
  const toGround = ([lon, lat]: readonly [number, number]): GroundPoint => projection.toGround({ lon, lat })
  const [west, south, east, north] = area.area.bbox
  const southWest = toGround([west, south])
  const northEast = toGround([east, north])
  const bounds: GroundBounds = { minX: southWest.x, maxX: northEast.x, minZ: northEast.z, maxZ: southWest.z }
  const toneColors = new Map<ToneName, SurfaceColor>()
  const colorOf = (name: ToneName): SurfaceColor => {
    let color = toneColors.get(name)
    if (color === undefined) {
      const tone: { base: keyof typeof PALETTE; toward?: keyof typeof PALETTE; amount?: number } = TONES[name]
      const [red, green, blue] = linearColor(
        PALETTE[tone.base],
        tone.toward === undefined ? undefined : PALETTE[tone.toward],
        tone.amount ?? 0
      )
      const light = NIGHT_LIGHTS[name]
      color = light === undefined ? [red, green, blue] : [red, green, blue, light === "lamp" ? LAMP_GLOW : windowGlow(0)]
      toneColors.set(name, color)
    }
    return color
  }
  // Each window lights up at its own share of lit windows, so a street lights up a window at a time as evening falls.
  const windows = createRandom(WINDOWS_SEED)
  const blockColor = (tone: ToneName): SurfaceColor => {
    const color = colorOf(tone)
    return tone === "glass" ? [color[0], color[1], color[2], windowGlow(1 - windows.next())] : color
  }

  const builder = createChunkedBuilder(CHUNK_METERS)
  const plate = {
    minX: bounds.minX - PLATE_MARGIN_METERS,
    maxX: bounds.maxX + PLATE_MARGIN_METERS,
    minZ: bounds.minZ - PLATE_MARGIN_METERS,
    maxZ: bounds.maxZ + PLATE_MARGIN_METERS
  }
  addSlab(builder, plate, -PLATE_DEPTH_METERS, 0, COLORS.ground, COLORS.plateSide)

  for (const { properties, geometry } of area.features) {
    if (properties.kind === "area" && geometry.type === "Polygon") {
      const rings = geometry.coordinates.map((ring) => ring.map(toGround))
      addFlatPolygon(builder, rings, LAYER_HEIGHT_METERS[properties.use], COLORS[properties.use])
    } else if (properties.kind === "road" && geometry.type === "LineString") {
      const line = geometry.coordinates.map(toGround)
      const width = roadWidth(properties.highway)
      if (isPath(properties.highway)) addRibbon(builder, line, width, LAYER_HEIGHT_METERS.path, COLORS.path)
      else if (properties.highway === "pedestrian") addRibbon(builder, line, width, LAYER_HEIGHT_METERS.pedestrian, COLORS.plaza)
      else addRibbon(builder, line, width, LAYER_HEIGHT_METERS.road, COLORS.road)
    }
  }

  for (const wall of plan.walls) addWall(builder, wall.frame, wall.bottom, wall.top, colorOf(wall.tone))
  for (const roof of plan.roofs) {
    if (roof.pitch === undefined) addFlatPolygon(builder, roof.rings, roof.height, colorOf(roof.tone))
    else addPitchedRoof(builder, roof.pitch, roof.height, colorOf(roof.tone), colorOf(roof.pitch.gableTone))
  }
  for (const block of plan.blocks) addBlock(builder, block, blockColor(block.tone))
  for (const prop of plan.props) addModel(builder, prop, MODELS[prop.model], colorOf)
  for (const sign of plan.signs) addSign(builder, sign, sign.lines ?? [signWords[sign.kind]], colorOf(sign.tone))
  for (const { corners, tone } of plan.paint) addFlatPolygon(builder, [[...corners, corners[0]]], LAYER_HEIGHT_METERS.paint, colorOf(tone))
  return { chunks: builder.finish(), bounds }
}

import { LIGHT_LOOKS } from "../art/lights"
import type { PlaceRegion } from "../geo/places"
import { createProjection, type GroundPoint, type LonLat } from "../geo/projection"
import type { MapArea } from "../map/schema"
import { createRandom } from "../platform/random"
import { archBlocks, archLights, isArch } from "./arch"
import { facadeLook, facadeParts, facadeStyle, floorsOf, roofProps, squashedHeight, storeysOf, wallLamp } from "./buildings"
import {
  createGrid,
  distanceToRings,
  distanceToSegment,
  extentOf,
  onWall,
  pointInRings,
  pullBack,
  seedOf,
  twiceSignedArea,
  wallFrames
} from "./ground"
import { propIdlers, standingGroup } from "./idlers"
import { propLights } from "./lights"
import { roadMarkings } from "./markings"
import type { Oneway, StreetLine } from "./network"
import { streetNetwork } from "./network"
import type { CityPlan, Idler, PropPlacement, TownPlan, WallBlock, WallFrame } from "./plan"
import { REGION_RULES, type RegionRules } from "./regions"
import { fountainGlow, fountainIn, isFountain } from "./fountains"
import { flatRoofOver, pitchedRoofOver } from "./roofs"
import {
  SHOPFRONT_FLOOR_METERS,
  SHOPFRONT_WIDTH,
  shopfrontFloorFor,
  type ShopfrontStyle,
  shopfrontFor,
  shopfrontParts,
  shopfrontWidthFor,
  signName
} from "./shopfronts"
import { furnitureFor, isPath, nearestOnSegments, pointsAlong, type RoadSegment, roadWidth, toward, treeProp } from "./street"

/** How far straight out from a wall's middle its street must begin, before any building, for the wall to count as a front. */
const FRONT_REACH_METERS = 10
const FRONT_STEP_METERS = 0.5
const SHOP_REACH_METERS = 25
const LAMP = { spacing: 30, apart: 12, curb: 0.8 }
const HYDRANT = { spacing: 85, apart: 40, curb: 0.45 }
const STALL = { apart: 20, clearOfLamps: 3, curb: 1.5 }
/** Wires run from each utility pole to the next along its side of the street: two from the crossarm's ends, a cable below. */
const WIRES = {
  longest: 40,
  thick: 0.12,
  runs: [
    { out: 0.9, top: 7.08 },
    { out: -0.9, top: 7.08 },
    { out: -0.2, top: 5.1 }
  ]
}
/** A pair of vending machines stands this far along from a wall's start, on a wall long enough that its door bay lies beyond. */
const VENDING = { fromStart: 1.3, halfWidth: 1.0, leastWall: 7.5, depth: 0.8 }
/** Buildings of more floors than this keep flat roofs. */
const MOST_PITCHED_FLOORS = 3
const HOT_DOG_CARTS = 3
/** People stand on the paving a little above the ground itself, as those who walk do. */
const WALKWAY_METERS = 0.07
const BIG_PARK_SQUARE_METERS = 3000
/** The classes of street the buses run along. */
const BUS_ROUTES = new Set(["trunk", "primary", "secondary"])
/** Flags fly from some buildings of four floors or more, and from most of those facing the park, as the university's do. */
const FLAG = { chance: 0.07, nearPark: 0.5, parkMeters: 45, out: 1.6 }
/** Picnics on the lawns of the big parks: one for every so much grass, clear of the paths, the trees and each other. */
const PICNIC = { everySquareMeters: 400, most: 24, clearOfEdge: 3, clearOfPath: 2.2, clearOfProps: 2.6, tries: 12 }
/** People stand about talking on the plazas: a group for every so much paving, clear of its edge and what stands on it. */
const GATHERING = { everySquareMeters: 260, most: 8, leastSquareMeters: 150, clearOfEdge: 2, clearOfProps: 2, tries: 12 }
/** A building no street reaches often has a lamp on its longest open wall, at most this high, lighting its yard. */
const YARD_LAMP = { share: 0.8, leastWall: 4, mostHeight: 2.8, underTop: 0.6 }

function onewayOf(tags: Readonly<Record<string, string>>): Oneway {
  const oneway = tags["oneway"]
  if (oneway === "yes" || oneway === "1" || oneway === "true") return "forward"
  return oneway === "-1" || oneway === "reverse" ? "backward" : "both"
}

/** How far fronts stand back from where the map puts them, so a narrow street shows past the roofs on its near side. */
const PULL_BACK_METERS = 4
/** A building that would lose over half its floor standing back that far stands back by the first of these shares that keeps it. */
const PULL_BACK_SHARES = [1, 0.75, 0.5, 0.25]
/** Shopfronts keep this far from either end of their wall. */
const WALL_END_METERS = 0.2

interface Building {
  id: string
  /** The outline and courtyards where the map puts them. */
  footprint: GroundPoint[][]
  /** The outline and courtyards as drawn, fronts pulled back from the street. */
  rings: GroundPoint[][]
  /** Every wall of the drawn rings, made once so each pass over them sees the same frames. */
  walls: WallFrame[]
  heightMeters: number
  drawnHeight: number
  yearBuilt: number | undefined
  tags: Readonly<Record<string, string>>
}

interface FrontWall {
  building: Building
  frame: WallFrame
  taken: [number, number][]
  shops: { along: [number, number]; look: ShopfrontStyle; name: string | undefined }[]
}

function pointKey(point: GroundPoint): string {
  return `${Math.round(point.x * 100)},${Math.round(point.z * 100)}`
}

/** The same key for a wall seen from either building that shares it. */
function edgeKey(from: GroundPoint, to: GroundPoint): string {
  const [a, b] = [pointKey(from), pointKey(to)].sort()
  return `${a}|${b}`
}

function wallKey(frame: WallFrame): string {
  return edgeKey(frame.from, frame.to)
}

/** Every building standing on each wall, by the wall's key: two for a wall neighbours share. */
function sharedWalls(buildings: readonly Building[]): Map<string, Building[]> {
  const shared = new Map<string, Building[]>()
  for (const building of buildings) {
    for (const frame of building.walls) {
      const key = wallKey(frame)
      shared.set(key, [...(shared.get(key) ?? []), building])
    }
  }
  return shared
}

/** The free stretch of a wall nearest centre that fits a shopfront, or undefined when the wall is full. */
function freeStretch(wall: FrontWall, centre: number): [number, number] | undefined {
  const edges = [WALL_END_METERS, ...wall.taken.flat().sort((a, b) => a - b), wall.frame.length - WALL_END_METERS]
  let best: [number, number] | undefined
  for (let index = 0; index < edges.length - 1; index += 2) {
    const from = edges[index] ?? 0
    const to = edges[index + 1] ?? 0
    if (to - from < SHOPFRONT_WIDTH.least) continue
    const width = Math.min(SHOPFRONT_WIDTH.most, to - from)
    const middle = Math.min(to - width / 2, Math.max(from + width / 2, centre))
    const stretch: [number, number] = [middle - width / 2, middle + width / 2]
    if (best === undefined || Math.abs(middle - centre) < Math.abs((best[0] + best[1]) / 2 - centre)) best = stretch
  }
  return best
}

/**
 * Once every shop on a wall has its place, widens each toward the width its name wants, into free wall either side: half
 * each way, and what one side lacks from the other. Widening first would crowd shops off their walls.
 */
function widenShops(wall: FrontWall): void {
  const shops = wall.shops.toSorted((a, b) => a.along[0] - b.along[0])
  for (const [index, shop] of shops.entries()) {
    const extra = shopfrontWidthFor(shop.name) - (shop.along[1] - shop.along[0])
    if (extra <= 0) continue
    const roomBefore = shop.along[0] - (shops[index - 1]?.along[1] ?? WALL_END_METERS)
    const roomAfter = (shops[index + 1]?.along[0] ?? wall.frame.length - WALL_END_METERS) - shop.along[1]
    const before = Math.min(roomBefore, Math.max(extra / 2, extra - roomAfter))
    shop.along[0] -= before
    shop.along[1] += Math.min(roomAfter, extra - before)
  }
}

/**
 * Everything the decoration rules put on an area's map, as its region builds: facades, shopfronts, roofs, street
 * furniture and trees, in metres from origin.
 */
export function planCity(area: MapArea, origin: LonLat, region: PlaceRegion): CityPlan {
  const rules = REGION_RULES[region]
  const projection = createProjection(origin)
  const toGround = ([lon, lat]: readonly [number, number]): GroundPoint => projection.toGround({ lon, lat })
  const town: TownPlan = {
    network: { junctions: [], points: [], walkways: [], lanes: [], turns: [], heads: [] },
    doors: [],
    stoops: [],
    flags: [],
    idlers: [],
    fountains: [],
    benches: [],
    vents: [],
    laundry: []
  }
  const plan: CityPlan = { walls: [], roofs: [], blocks: [], props: [], signs: [], paint: [], lights: [], town }

  const streets: RoadSegment[] = []
  const streetLines: StreetLine[] = []
  const paths: RoadSegment[] = []
  const pathLines: GroundPoint[][] = []
  const parks: GroundPoint[][][] = []
  const plazas: GroundPoint[][][] = []
  const pitches = new Set<GroundPoint[][]>()
  const waters: GroundPoint[][][] = []
  const buildings: Building[] = []
  const places: { point: GroundPoint; tags: Readonly<Record<string, string>>; id: string }[] = []
  const trees: { point: GroundPoint; trunk: number | undefined; id: string }[] = []
  for (const { properties, geometry } of area.features) {
    if (properties.kind === "road" && geometry.type === "LineString") {
      const line = geometry.coordinates.map(toGround)
      const halfWidth = roadWidth(properties.highway) / 2
      const target = isPath(properties.highway) ? paths : streets
      if (isPath(properties.highway)) pathLines.push(line)
      else if (properties.highway !== "service" && properties.highway !== "pedestrian") {
        streetLines.push({ line, halfWidth, oneway: onewayOf(properties.tags), busRoute: BUS_ROUTES.has(properties.highway) })
      }
      for (let index = 0; index < line.length - 1; index++) {
        target.push({ from: line[index] as GroundPoint, to: line[index + 1] as GroundPoint, halfWidth })
      }
    } else if (properties.kind === "building" && geometry.type === "Polygon") {
      const rings = geometry.coordinates.map((ring) => ring.map(toGround))
      const heightMeters = properties.heightMeters
      buildings.push({
        id: properties.id,
        footprint: rings,
        rings,
        walls: rings.flatMap((ring, index) => wallFrames(ring, index > 0)),
        heightMeters,
        drawnHeight: isArch(properties.tags) ? (heightMeters + squashedHeight(heightMeters)) / 2 : squashedHeight(heightMeters),
        yearBuilt: properties.yearBuilt,
        tags: properties.tags
      })
    } else if (properties.kind === "area" && geometry.type === "Polygon") {
      const rings = geometry.coordinates.map((ring) => ring.map(toGround))
      if (properties.use === "plaza") {
        plazas.push(rings)
        if (properties.tags["leisure"] === "pitch") pitches.add(rings)
      } else if (properties.use === "water") {
        waters.push(rings)
        if (isFountain(properties.tags)) town.fountains.push(fountainIn(rings[0] ?? []))
      } else if (Math.abs(twiceSignedArea(rings[0] ?? [])) / 2 >= BIG_PARK_SQUARE_METERS) parks.push(rings)
    } else if (properties.kind === "place" && geometry.type === "Point") {
      places.push({ point: toGround(geometry.coordinates), tags: properties.tags, id: properties.id })
    } else if (properties.kind === "tree" && geometry.type === "Point") {
      trees.push({ point: toGround(geometry.coordinates), trunk: properties.trunkDiameterCm, id: properties.id })
    }
  }

  const streetGrid = createGrid<RoadSegment>(40)
  for (const segment of streets) {
    const { min, max } = extentOf([segment.from, segment.to])
    streetGrid.add(segment, min, max)
  }
  const pathGrid = createGrid<RoadSegment>(40)
  for (const segment of paths) {
    const { min, max } = extentOf([segment.from, segment.to])
    pathGrid.add(segment, min, max)
  }
  const onStreet = (point: GroundPoint): boolean =>
    streetGrid.near(point, 12).some((segment) => distanceToSegment(point, segment.from, segment.to).distance < segment.halfWidth + 0.3)

  // Walls two buildings share are hidden up to the shorter one's height.
  let shared = sharedWalls(buildings)
  const hiddenUpTo = (frame: WallFrame, building: Building): number =>
    Math.max(0, ...(shared.get(wallKey(frame)) ?? []).filter((other) => other !== building).map((other) => other.drawnHeight))

  const footprintGrid = createGrid<Building>(40)
  for (const building of buildings) {
    const { min, max } = extentOf(building.footprint[0] ?? [])
    footprintGrid.add(building, min, max)
  }
  const inFootprint = (point: GroundPoint): boolean =>
    footprintGrid.near(point, 0).some((building) => pointInRings(point, building.footprint))
  const inStreet = (point: GroundPoint): boolean =>
    streetGrid.near(point, 12).some((segment) => distanceToSegment(point, segment.from, segment.to).distance < segment.halfWidth)
  // A front is a whole wall that looks straight out onto a street: a wall facing a neighbour across a gap is not one.
  const looksOntoStreet = (frame: WallFrame): boolean => {
    for (let out = FRONT_STEP_METERS / 2; out <= FRONT_REACH_METERS; out += FRONT_STEP_METERS) {
      const point = onWall(frame, frame.length / 2, out)
      if (inFootprint(point)) return false
      if (inStreet(point)) return true
    }
    return false
  }
  const frontsByBuilding = new Map<Building, FrontWall[]>()
  const frontGrid = createGrid<FrontWall>(30)
  for (const building of buildings) {
    if (isArch(building.tags)) continue
    const fronts: FrontWall[] = []
    for (const frame of building.walls) {
      if (frame.length < 2.5 || hiddenUpTo(frame, building) > 0 || !looksOntoStreet(frame)) continue
      const front: FrontWall = { building, frame, taken: [], shops: [] }
      fronts.push(front)
      const { min, max } = extentOf([frame.from, frame.to])
      frontGrid.add(front, min, max)
    }
    frontsByBuilding.set(building, fronts)
  }

  // Fronts step back from their street; neighbours in a row step back together, so the walls they share still meet.
  for (const [building, fronts] of frontsByBuilding) {
    if (fronts.length === 0) continue
    const frontKeys = new Set(fronts.map(({ frame }) => wallKey(frame)))
    const movedTo = new Map<string, string>()
    building.rings = building.footprint.map((ring, index) => {
      const pulled = PULL_BACK_SHARES.map((share) =>
        pullBack(ring, index > 0, (from, to) => (frontKeys.has(edgeKey(from, to)) ? PULL_BACK_METERS * share : 0))
      ).find((each) => each !== undefined) ?? [...ring]
      for (let point = 0; point < ring.length - 1; point++) {
        const [from, to, newFrom, newTo] = [ring[point], ring[point + 1], pulled[point], pulled[point + 1]] as GroundPoint[]
        if (from !== undefined && to !== undefined && newFrom !== undefined && newTo !== undefined) {
          movedTo.set(edgeKey(from, to), edgeKey(newFrom, newTo))
        }
      }
      return pulled
    })
    building.walls = building.rings.flatMap((ring, index) => wallFrames(ring, index > 0))
    const wallsByKey = new Map(building.walls.map((frame) => [wallKey(frame), frame]))
    for (const front of fronts) front.frame = wallsByKey.get(movedTo.get(wallKey(front.frame)) ?? "") ?? front.frame
  }
  shared = sharedWalls(buildings)

  const buildingGrid = createGrid<Building>(40)
  for (const building of buildings) {
    const { min, max } = extentOf(building.rings[0] ?? [])
    buildingGrid.add(building, min, max)
  }
  const insideBuilding = (point: GroundPoint): boolean =>
    buildingGrid.near(point, 0).some((building) => pointInRings(point, building.rings))

  // Each shop takes a stretch of the nearest front, preferring the building it stands in.
  for (const place of places) {
    const look = shopfrontFor(place.tags)
    if (look === undefined) continue
    const candidates = frontGrid.near(place.point, SHOP_REACH_METERS).filter(({ building }) => building.drawnHeight >= 4)
    const own = candidates.filter(({ building }) => pointInRings(place.point, building.footprint))
    const pool = own.length > 0 ? own : candidates
    let best: { wall: FrontWall; distance: number; centre: number } | undefined
    for (const wall of pool) {
      const { distance, point } = distanceToSegment(place.point, wall.frame.from, wall.frame.to)
      if (distance > SHOP_REACH_METERS || (best !== undefined && distance >= best.distance)) continue
      const centre = Math.hypot(point.x - wall.frame.from.x, point.z - wall.frame.from.z)
      best = { wall, distance, centre }
    }
    if (best === undefined) continue
    const name = signName(place.tags)
    const stretch = freeStretch(best.wall, best.centre)
    if (stretch === undefined) continue
    best.wall.taken.push(stretch)
    best.wall.shops.push({ along: stretch, look, name })
  }

  for (const wall of [...frontsByBuilding.values()].flat()) widenShops(wall)
  plan.props.push(...vendingMachines([...frontsByBuilding.values()].flat(), rules, area.area.name, insideBuilding, onStreet))

  for (const building of buildings) {
    const outer = building.rings[0] ?? []
    if (isArch(building.tags)) {
      plan.blocks.push(...archBlocks(outer, building.drawnHeight))
      plan.lights.push(...archLights(outer, building.drawnHeight))
      continue
    }
    const fronts = frontsByBuilding.get(building) ?? []
    const hasShop = fronts.some((front) => front.shops.length > 0)
    const floors = floorsOf(building.heightMeters, building.tags["building:levels"])
    const floorSquareMeters = Math.abs(twiceSignedArea(building.footprint[0] ?? [])) / 2
    const random = createRandom(seedOf(building.id))
    const facts = { ...building, floors, floorSquareMeters, kind: building.tags["building"], hasShop }
    const style = facadeStyle(region, facts, random.next())
    const look = facadeLook(style, random)
    const height = building.drawnHeight
    const shopFloor = Math.max(
      SHOPFRONT_FLOOR_METERS.oneLine,
      ...fronts.flatMap((front) => front.shops.map((shop) => shopfrontFloorFor(shop.along, shop.name)))
    )
    const groundTop = hasShop ? Math.min(shopFloor, height - 0.3) : Math.min(4.0, Math.max(3.0, height * 0.3))
    const storeys = storeysOf(height, floors, groundTop)

    let mainFront: WallFrame | undefined
    let longestOpen: WallFrame | undefined
    for (const frame of building.walls) {
      const bottom = hiddenUpTo(frame, building)
      if (bottom >= height) continue
      plan.walls.push({ frame, bottom, top: height, tone: look.wall })
      // A wall only part hidden is a bare side wall above a lower neighbour.
      if (bottom > 0) continue
      if (longestOpen === undefined || frame.length > longestOpen.length) longestOpen = frame
      const front = fronts.find((candidate) => candidate.frame === frame)
      if (front !== undefined && (mainFront === undefined || frame.length > mainFront.length)) mainFront = frame
      const parts = facadeParts({ frame, isFront: front !== undefined, taken: front?.taken ?? [] }, look, storeys, height, random)
      plan.blocks.push(...parts.blocks)
      plan.props.push(...parts.props)
      plan.lights.push(...parts.lights)
      town.doors.push(...parts.doors.filter(({ point }) => !insideBuilding(point)))
      town.stoops.push(...parts.stoops)
      for (const shop of front?.shops ?? []) {
        const shopfront = shopfrontParts(frame, shop.along, storeys.groundTop, shop.look, shop.name)
        plan.blocks.push(...shopfront.blocks)
        plan.signs.push(shopfront.sign)
        plan.lights.push(...shopfront.lights)
        if (!insideBuilding(shopfront.door.point)) town.doors.push(shopfront.door)
        plan.props.push(...shopfront.props.filter((placed) => !insideBuilding(placed) && !onStreet(placed)))
      }
    }
    if (fronts.length === 0 && longestOpen !== undefined && longestOpen.length >= YARD_LAMP.leastWall) {
      const lampBottom = Math.min(YARD_LAMP.mostHeight, height - YARD_LAMP.underTop)
      if (createRandom(seedOf(`${building.id}/yard lamp`)).next() < YARD_LAMP.share && lampBottom > 1.5) {
        const lamp = wallLamp(longestOpen, longestOpen.length / 2, lampBottom)
        plan.blocks.push(lamp.block)
        plan.lights.push({ ...lamp.light, look: LIGHT_LOOKS.yardLamp })
      }
    }
    if (mainFront !== undefined && floors >= 4 && mainFront.length >= 6) {
      const middle = onWall(mainFront, mainFront.length / 2)
      const nearPark = parks.some((rings) => distanceToRings(middle, rings) < FLAG.parkMeters)
      if (random.next() < (nearPark ? FLAG.nearPark : FLAG.chance)) {
        const along = mainFront.length * 0.25
        const poleHeight = storeys.groundTop + 0.5
        plan.blocks.push({
          frame: mainFront,
          along: [along - 0.06, along + 0.06],
          height: [poleHeight - 0.06, poleHeight + 0.06],
          out: [0, FLAG.out],
          tone: "iron"
        })
        const tones = ["flagRed", "awningGreen", "awningPink", "flagViolet"] as const
        town.flags.push({
          base: onWall(mainFront, along),
          outward: mainFront.outward,
          height: poleHeight,
          tone: nearPark ? "flagViolet" : (tones[Math.floor(random.next() * tones.length)] ?? "flagRed")
        })
      }
    }
    const pitch =
      look.pitched !== undefined && floors <= MOST_PITCHED_FLOORS ? pitchedRoofOver(outer, look.pitched.hip, look.wall) : undefined
    if (look.pitched !== undefined && pitch !== undefined) {
      plan.roofs.push({ rings: building.rings, height, tone: look.pitched.tone, pitch })
      continue
    }
    const roof = flatRoofOver(building.rings, height, look.roof, look.wall)
    plan.roofs.push(...roof.roofs)
    plan.walls.push(...roof.walls)
    const roofArea = Math.abs(twiceSignedArea(roof.rings[0] ?? [])) / 2
    const facing = mainFront?.outward ?? building.walls[0]?.outward ?? { x: 0, z: 1 }
    plan.props.push(...roofProps(roof.rings, roof.height, style, floors, roofArea, facing, random))
  }

  plan.props.push(...trees.map(({ point, trunk, id }) => treeProp(point, trunk, createRandom(seedOf(id)))))
  plan.props.push(...streetFurniture(places, streetGrid, pathGrid))
  const furniture = seededAlongStreets(streetLines, plan.props, rules, insideBuilding, onStreet)
  plan.props.push(...furniture.props)
  plan.blocks.push(...furniture.wires)
  if (rules.hotDogCarts) plan.props.push(...hotDogCarts(pathLines, parks, area.area.name))
  const outdoors = outdoorLife(
    parks,
    plazas,
    pitches,
    waters,
    plan.props,
    pathGrid,
    area.area.name,
    (point) => insideBuilding(point) || onStreet(point)
  )
  plan.props.push(...outdoors.props)
  plan.paint.push(...roadMarkings(streetLines, rules.centreLine))
  town.network = streetNetwork(streetLines, pathLines, rules.drivesOn)
  for (const head of town.network.heads) {
    plan.props.push({ model: "trafficLight", x: head.point.x, y: 0, z: head.point.z, front: head.facing, scale: 1 })
  }
  plan.lights.push(...propLights(plan.props), ...town.fountains.map(fountainGlow))
  town.idlers = [...propIdlers(plan.props), ...outdoors.idlers]
  town.benches = plan.props.filter(({ model }) => model === "bench")
  town.vents = plan.props.filter(({ model }) => model === "roofVent")
  town.laundry = plan.props.filter(({ model }) => model === "laundryLine")
  return plan
}

function streetFurniture(
  places: readonly { point: GroundPoint; tags: Readonly<Record<string, string>>; id: string }[],
  streetGrid: { near(point: GroundPoint, radius: number): RoadSegment[] },
  pathGrid: { near(point: GroundPoint, radius: number): RoadSegment[] }
): PropPlacement[] {
  const props: PropPlacement[] = []
  for (const { point, tags, id } of places) {
    const model = furnitureFor(tags)
    if (model === undefined) continue
    const random = createRandom(seedOf(id))
    const angle = random.next() * Math.PI * 2
    const fallback = { x: Math.sin(angle), z: Math.cos(angle) }
    const path = nearestOnSegments(point, [...pathGrid.near(point, 8), ...streetGrid.near(point, 20)])
    // Benches face the path they sit beside; a subway stair runs along its street.
    const front = path === undefined ? fallback : model === "subwayEntrance" ? path.along : toward(point, path.point, fallback)
    props.push({ model, x: point.x, y: 0, z: point.z, front, scale: 1 })
  }
  return props
}

/**
 * The region's street lights, with wires between them where they are utility poles, and its hydrants or stalls, at a
 * steady spacing along each street, where the map has none of its own nearby.
 */
function seededAlongStreets(
  streets: readonly { line: GroundPoint[]; halfWidth: number }[],
  placed: readonly PropPlacement[],
  rules: RegionRules,
  insideBuilding: (point: GroundPoint) => boolean,
  onStreet: (point: GroundPoint) => boolean
): { props: PropPlacement[]; wires: WallBlock[] } {
  const props: PropPlacement[] = []
  const wires: WallBlock[] = []
  const lamps = placed.filter(({ model }) => model === "lamp" || model === rules.streetLight).map(({ x, z }) => ({ x, z }))
  const hydrants = placed.filter(({ model }) => model === "hydrant").map(({ x, z }) => ({ x, z }))
  const stalls: GroundPoint[] = []
  const free = (point: GroundPoint, others: readonly GroundPoint[], apart: number): boolean =>
    !insideBuilding(point) && !onStreet(point) && others.every((other) => Math.hypot(other.x - point.x, other.z - point.z) >= apart)
  streets.forEach(({ line, halfWidth }, index) => {
    const lastOnSide = new Map<number, GroundPoint>()
    for (const { point, along } of pointsAlong(line, LAMP.spacing, LAMP.spacing / 2)) {
      for (const side of [1, -1]) {
        const out = { x: -along.z * side, z: along.x * side }
        const spot = { x: point.x + out.x * (halfWidth + LAMP.curb), z: point.z + out.z * (halfWidth + LAMP.curb) }
        if (!free(spot, lamps, LAMP.apart)) {
          lastOnSide.delete(side)
          continue
        }
        lamps.push(spot)
        props.push({ model: rules.streetLight, x: spot.x, y: 0, z: spot.z, front: { x: -out.x, z: -out.z }, scale: 1 })
        const last = lastOnSide.get(side)
        lastOnSide.set(side, spot)
        if (rules.streetLight === "utilityPole" && last !== undefined) wires.push(...wiresBetween(last, spot, side, insideBuilding))
      }
    }
    const stallSpacing = rules.stallEveryMeters ?? Number.POSITIVE_INFINITY
    for (const { point, along } of pointsAlong(line, stallSpacing, stallSpacing / 2)) {
      const side = index % 2 === 0 ? -1 : 1
      const out = { x: -along.z * side, z: along.x * side }
      const spot = { x: point.x + out.x * (halfWidth + STALL.curb), z: point.z + out.z * (halfWidth + STALL.curb) }
      if (!free(spot, stalls, STALL.apart) || !free(spot, lamps, STALL.clearOfLamps)) continue
      stalls.push(spot)
      props.push({ model: "kiosk", x: spot.x, y: 0, z: spot.z, front: { x: -out.x, z: -out.z }, scale: 1 })
    }
    if (!rules.hydrants) return
    for (const { point, along } of pointsAlong(line, HYDRANT.spacing, HYDRANT.spacing / 3)) {
      const side = index % 2 === 0 ? 1 : -1
      const out = { x: -along.z * side, z: along.x * side }
      const spot = { x: point.x + out.x * (halfWidth + HYDRANT.curb), z: point.z + out.z * (halfWidth + HYDRANT.curb) }
      if (!free(spot, hydrants, HYDRANT.apart)) continue
      hydrants.push(spot)
      props.push({ model: "hydrant", x: spot.x, y: 0, z: spot.z, front: { x: -out.x, z: -out.z }, scale: 1 })
    }
  })
  return { props, wires }
}

/** The wires from one utility pole to the next on the same side of a street, none where they would pass through a building. */
function wiresBetween(from: GroundPoint, to: GroundPoint, side: number, insideBuilding: (point: GroundPoint) => boolean): WallBlock[] {
  const length = Math.hypot(to.x - from.x, to.z - from.z)
  if (length === 0 || length > WIRES.longest) return []
  const along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length }
  // The poles face the street; so do the wires' sides, the crossarm's street end first.
  const outward = { x: along.z * side, z: -along.x * side }
  const frame: WallFrame = { from, to, length, along, outward }
  if ([0.25, 0.5, 0.75].some((share) => insideBuilding(onWall(frame, length * share)))) return []
  return WIRES.runs.map(({ out, top }) => ({
    frame,
    along: [0, length],
    height: [top - WIRES.thick, top],
    out: [out - WIRES.thick / 2, out + WIRES.thick / 2],
    tone: "iron"
  }))
}

/**
 * A pair of vending machines against a share of the walls that look onto a street, near their start, where no shop is
 * and the sidewalk in front is clear.
 */
function vendingMachines(
  fronts: readonly FrontWall[],
  rules: RegionRules,
  seed: string,
  insideBuilding: (point: GroundPoint) => boolean,
  onStreet: (point: GroundPoint) => boolean
): PropPlacement[] {
  if (rules.vendingShare === 0) return []
  const random = createRandom(seedOf(`${seed}/vending machines`))
  const props: PropPlacement[] = []
  for (const front of fronts) {
    if (front.frame.length < VENDING.leastWall || random.next() >= rules.vendingShare) continue
    const centre = VENDING.fromStart
    const stretch: [number, number] = [centre - VENDING.halfWidth, centre + VENDING.halfWidth]
    if (front.taken.some(([from, to]) => stretch[0] < to && stretch[1] > from)) continue
    const ahead = onWall(front.frame, centre, VENDING.depth)
    if (insideBuilding(ahead) || onStreet(ahead)) continue
    front.taken.push(stretch)
    const { x, z } = onWall(front.frame, centre)
    props.push({ model: "vendingMachine", x, y: 0, z, front: front.frame.outward, scale: 1 })
  }
  return props
}

/**
 * Picnic blankets on the lawns of the big parks, and groups standing about on the plazas, round a lamp unless the plaza
 * is a pitch where a game is played, each clear of the paths, the water and whatever already stands there.
 */
function outdoorLife(
  parks: readonly GroundPoint[][][],
  plazas: readonly GroundPoint[][][],
  pitches: ReadonlySet<GroundPoint[][]>,
  waters: readonly GroundPoint[][][],
  placed: readonly PropPlacement[],
  pathGrid: { near(point: GroundPoint, radius: number): RoadSegment[] },
  seed: string,
  blocked: (point: GroundPoint) => boolean
): { props: PropPlacement[]; idlers: Idler[] } {
  const random = createRandom(seedOf(`${seed}/outdoor life`))
  const taken = createGrid<GroundPoint>(10)
  for (const { x, z } of placed) taken.add({ x, z }, { x, z }, { x, z })
  const clearOf = (point: GroundPoint, meters: number): boolean =>
    taken.near(point, meters).every((other) => Math.hypot(other.x - point.x, other.z - point.z) >= meters)
  const inAny = (point: GroundPoint, areas: readonly GroundPoint[][][]): boolean => areas.some((rings) => pointInRings(point, rings))
  /** A point within the rings, clear of their edge and of what is placed, that suits; a few tries, then none. */
  const spotIn = (
    rings: readonly GroundPoint[][],
    edge: number,
    apart: number,
    suits: (point: GroundPoint) => boolean
  ): GroundPoint | undefined => {
    const { min, max } = extentOf(rings[0] ?? [])
    for (let attempt = 0; attempt < PICNIC.tries; attempt++) {
      const point = { x: min.x + random.next() * (max.x - min.x), z: min.z + random.next() * (max.z - min.z) }
      if (!pointInRings(point, rings) || distanceToRings(point, rings) < edge || blocked(point)) continue
      if (clearOf(point, apart) && suits(point)) return point
    }
    return undefined
  }
  const offPaths = (point: GroundPoint): boolean =>
    pathGrid.near(point, 8).every((path) => distanceToSegment(point, path.from, path.to).distance >= path.halfWidth + PICNIC.clearOfPath)
  const props: PropPlacement[] = []
  for (const rings of parks) {
    const picnics = Math.min(PICNIC.most, Math.floor(Math.abs(twiceSignedArea(rings[0] ?? [])) / 2 / PICNIC.everySquareMeters))
    for (let picnic = 0; picnic < picnics; picnic++) {
      const lawn = (point: GroundPoint): boolean => offPaths(point) && !inAny(point, plazas) && !inAny(point, waters)
      const spot = spotIn(rings, PICNIC.clearOfEdge, PICNIC.clearOfProps, lawn)
      const angle = random.next() * Math.PI * 2
      const model = random.next() < 0.5 ? "picnicBlanket" : "picnicBlanketPink"
      if (spot === undefined) continue
      taken.add(spot, spot, spot)
      props.push({ model, x: spot.x, y: 0, z: spot.z, front: { x: Math.sin(angle), z: Math.cos(angle) }, scale: 1 })
    }
  }
  const idlers: Idler[] = []
  for (const rings of plazas) {
    const squareMeters = Math.abs(twiceSignedArea(rings[0] ?? [])) / 2
    if (squareMeters < GATHERING.leastSquareMeters) continue
    const groups = Math.min(GATHERING.most, Math.ceil(squareMeters / GATHERING.everySquareMeters))
    for (let group = 0; group < groups; group++) {
      const dry = (point: GroundPoint): boolean =>
        waters.every((water) => !pointInRings(point, water) && distanceToRings(point, water) >= 1.5)
      const spot = spotIn(rings, GATHERING.clearOfEdge, GATHERING.clearOfProps, dry)
      if (spot === undefined) continue
      taken.add(spot, spot, spot)
      idlers.push(...standingGroup(spot, WALKWAY_METERS, random))
      if (!pitches.has(rings)) props.push({ model: "lamp", x: spot.x, y: 0, z: spot.z, front: { x: 0, z: 1 }, scale: 1 })
    }
  }
  return { props, idlers }
}

/** A few hot dog carts at the gates of the big parks: where a path meets the park's edge. */
function hotDogCarts(pathLines: readonly GroundPoint[][], parks: readonly GroundPoint[][][], seed: string): PropPlacement[] {
  const random = createRandom(seedOf(`${seed}/hot dog carts`))
  const gates: { point: GroundPoint; along: GroundPoint }[] = []
  for (const line of pathLines) {
    for (const [end, next] of [
      [line[0], line[1]],
      [line.at(-1), line.at(-2)]
    ] as const) {
      if (end === undefined || next === undefined) continue
      if (!parks.some((rings) => distanceToRings(end, rings) < 4)) continue
      gates.push({ point: end, along: toward(end, next, { x: 0, z: 1 }) })
    }
  }
  const props: PropPlacement[] = []
  while (props.length < HOT_DOG_CARTS && gates.length > 0) {
    const [gate] = gates.splice(Math.floor(random.next() * gates.length), 1)
    if (gate === undefined || props.some(({ x, z }) => Math.hypot(x - gate.point.x, z - gate.point.z) < 50)) continue
    const side = { x: -gate.along.z, z: gate.along.x }
    props.push({
      model: "hotDogCart",
      x: gate.point.x + side.x * 2.6 + gate.along.x * 3,
      y: 0,
      z: gate.point.z + side.z * 2.6 + gate.along.z * 3,
      front: { x: -side.x, z: -side.z },
      scale: 1
    })
  }
  return props
}

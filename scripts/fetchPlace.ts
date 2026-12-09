// Builds one place's map from global data alone: OpenStreetMap, and Overture's buildings and businesses where
// OpenStreetMap has none; heights nobody measured are estimated. Run by hand: `pnpm place:fetch shimokitazawa`.
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { PLACE_NAMES, PLACES, type PlaceName } from "../src/geo/places.ts"
import { MAP_AREA_SCHEMA, type MapArea, type MapFeature } from "../src/map/schema.ts"
import type { Bbox } from "./geometry.ts"
import { estimateHeights } from "./heights.ts"
import { osmToFeatures, osmTrees, parseOsm } from "./osm.ts"
import { fetchOverture, OVERTURE_RELEASE, overtureCredits, overtureHeights, overtureOnlyBuildings, overturePlaces } from "./overture.ts"

const USER_AGENT = "huggle-prototype map fetch script"

const name = process.argv[2]
const placeName = PLACE_NAMES.find((each) => each === name)
const place = placeName === undefined ? undefined : PLACES[placeName]
if (placeName === undefined || place?.sources !== "global") {
  const global = PLACE_NAMES.filter((each) => PLACES[each].sources === "global")
  throw new Error(`place = ${name} is not one built from global data: ${global.join(", ")}`)
}
const output = path.resolve(import.meta.dirname, "../data", `${placeName satisfies PlaceName}.geojson`)
const bbox: Bbox = [...place.bbox]

const response = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox.join(",")}`, {
  headers: { Accept: "application/json", "User-Agent": USER_AGENT }
})
if (!response.ok) throw new Error(`OpenStreetMap answered ${response.status} ${response.statusText} for ${placeName}`)
const elements = parseOsm(await response.json())
const overture = await fetchOverture(bbox)

const heights = overtureHeights(overture.buildings)
const osm = osmToFeatures(elements, bbox, (id) => heights.get(id.replace(/^(relation\/\d+)\/\d+$/, "$1")))
const traced = overtureOnlyBuildings(overture.buildings, bbox)
const buildings: MapFeature[] = [...osm.features, ...traced.features].filter(({ properties }) => properties.kind === "building")
const estimated = estimateHeights(buildings, new Set([...osm.guessedHeights, ...traced.guessedHeights]), place.origin)
for (const feature of buildings) {
  const height = estimated.get(feature.properties.id)
  if (height !== undefined && feature.properties.kind === "building") feature.properties.heightMeters = Math.round(height * 100) / 100
}
const businesses = overturePlaces(overture.places, osm.features, bbox)
const kept = new Set(businesses.map(({ properties }) => properties.id))
const credits = overtureCredits([
  ...overture.buildings.flatMap(({ datasets }) => datasets),
  ...overture.places.filter(({ id }) => kept.has(`overture/${id}`)).flatMap(({ datasets }) => datasets)
])

const area: MapArea = MAP_AREA_SCHEMA.parse({
  type: "FeatureCollection",
  area: {
    name: placeName,
    bbox,
    sources: [
      "© OpenStreetMap contributors (ODbL): buildings, roads, parks, water, places, trees",
      `Overture Maps Foundation, release ${OVERTURE_RELEASE}: buildings and heights (ODbL), and businesses`,
      ...credits,
      `Estimated by rule: the heights of ${estimated.size} buildings no source measured`
    ]
  },
  features: [...osm.features, ...traced.features, ...osmTrees(elements, bbox), ...businesses]
})

await mkdir(path.dirname(output), { recursive: true })
await writeFile(output, `${JSON.stringify(area)}\n`)

const counts = new Map<string, number>()
for (const feature of area.features) counts.set(feature.properties.kind, (counts.get(feature.properties.kind) ?? 0) + 1)
console.log(`Wrote ${path.relative(process.cwd(), output)}: ${[...counts].map(([kind, count]) => `${count} ${kind}`).join(", ")}`)
const osmBuildings = osm.features.filter(({ properties }) => properties.kind === "building").length
console.log(
  `Buildings: ${osmBuildings} from OpenStreetMap, ${traced.features.length} traced by Overture's sources, ${estimated.size} with estimated heights; ${businesses.length} businesses from Overture`
)
if (osm.skippedRelations > 0) console.log(`Left out ${osm.skippedRelations} relations whose member ways do not each close on themselves.`)

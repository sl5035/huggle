// Fetches the test area from OpenStreetMap and NYC Open Data, checks it against the map format, and writes it to
// data/. Run by hand: `pnpm map:fetch`. The app never calls these services itself.
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { MAP_AREA_SCHEMA, type MapArea } from "../src/map/schema.ts"
import type { Bbox } from "./geometry.ts"
import { parseBuildingFacts, parseTrees } from "./nyc.ts"
import { osmToFeatures, parseOsm } from "./osm.ts"

const AREA_NAME = "washington-square"
const BBOX: Bbox = [-74.0035, 40.728, -73.9945, 40.734]
const USER_AGENT = "huggle-prototype map fetch script"
const OUTPUT = path.resolve(import.meta.dirname, "../data", `${AREA_NAME}.geojson`)

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": USER_AGENT } })
  if (!response.ok) {
    throw new Error(`GET ${url} answered ${response.status} ${response.statusText}`)
  }
  return response.json()
}

function socrata(dataset: string, geometryColumn: string, select: string): string {
  const [west, south, east, north] = BBOX
  const query = new URLSearchParams({
    $select: select,
    $where: `within_box(${geometryColumn}, ${north}, ${west}, ${south}, ${east})`,
    $limit: "50000"
  })
  return `https://data.cityofnewyork.us/resource/${dataset}.json?${query.toString()}`
}

const [osmJson, footprintsJson, treesJson] = await Promise.all([
  getJson(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${BBOX.join(",")}`),
  getJson(socrata("5zhs-2jue", "the_geom", "bin,height_roof,construction_year")),
  getJson(socrata("hn5i-inap", "location", "objectid,tpstructure,dbh,genusspecies,location"))
])

const facts = parseBuildingFacts(footprintsJson, new Date().getFullYear())
const { features, skippedRelations } = osmToFeatures(parseOsm(osmJson), BBOX, (_id, tags) => facts.get(tags["nycdoitt:bin"] ?? ""))
const area: MapArea = MAP_AREA_SCHEMA.parse({
  type: "FeatureCollection",
  area: {
    name: AREA_NAME,
    bbox: BBOX,
    sources: [
      "© OpenStreetMap contributors (ODbL): buildings, roads, parks, water, places",
      "NYC Open Data, Building Footprints: heights and years built",
      "NYC Open Data, Forestry Tree Points: street trees"
    ]
  },
  features: [...features, ...parseTrees(treesJson, BBOX)]
})

await mkdir(path.dirname(OUTPUT), { recursive: true })
await writeFile(OUTPUT, `${JSON.stringify(area)}\n`)

const counts = new Map<string, number>()
for (const feature of area.features) counts.set(feature.properties.kind, (counts.get(feature.properties.kind) ?? 0) + 1)
console.log(`Wrote ${path.relative(process.cwd(), OUTPUT)}: ${[...counts].map(([kind, count]) => `${count} ${kind}`).join(", ")}`)
if (skippedRelations > 0) console.log(`Left out ${skippedRelations} relations whose member ways do not each close on themselves.`)

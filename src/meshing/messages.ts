import type { TownPlan } from "../decor/plan"
import type { PlaceRegion } from "../geo/places"
import type { LonLat } from "../geo/projection"
import type { MapMesh, SignWords } from "./mapMesh"

/** What the page asks the map worker for: the map file, the words its shop signs say, where its scene is measured from, and its region. */
export interface MapRequest {
  url: string
  signWords: SignWords
  origin: LonLat
  region: PlaceRegion
}

/** What the map worker answers: the map to draw, and what the life of its streets needs. */
export type MapResponse = { kind: "mesh"; mesh: MapMesh; town: TownPlan } | { kind: "failed"; message: string }

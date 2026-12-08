import type { TownPlan } from "../decor/plan"
import type { MapMesh, SignWords } from "./mapMesh"

/** What the page asks the map worker for: the map file, and the words its shop signs say. */
export interface MapRequest {
  url: string
  signWords: SignWords
}

/** What the map worker answers: the map to draw, and what the life of its streets needs. */
export type MapResponse = { kind: "mesh"; mesh: MapMesh; town: TownPlan } | { kind: "failed"; message: string }

import type { MapMesh } from "./mapMesh"

/** What the page asks the map worker for. */
export interface MapRequest {
  url: string
}

/** What the map worker answers. */
export type MapResponse = { kind: "mesh"; mesh: MapMesh } | { kind: "failed"; message: string }

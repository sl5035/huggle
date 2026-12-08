import type { MapMesh, SignWords } from "./mapMesh"

/** What the page asks the map worker for: the map file, and the words its shop signs say. */
export interface MapRequest {
  url: string
  signWords: SignWords
}

/** What the map worker answers. */
export type MapResponse = { kind: "mesh"; mesh: MapMesh } | { kind: "failed"; message: string }

import { planCity } from "./decor/city"
import { parseMapArea } from "./map/schema"
import { buildMapMesh } from "./meshing/mapMesh"
import type { MapRequest, MapResponse } from "./meshing/messages"
import { fetchJson } from "./platform/http"

// The page's own typings describe a window; a worker's global scope differs in these two members.
interface WorkerScope {
  onmessage: ((event: MessageEvent<MapRequest>) => void) | null
  postMessage(message: MapResponse, transfer?: Transferable[]): void
}
const scope = self as unknown as WorkerScope

async function answer(request: MapRequest): Promise<void> {
  try {
    const area = parseMapArea(await fetchJson(request.url))
    const plan = planCity(area, request.origin, request.region)
    const mesh = buildMapMesh(area, plan, request.signWords, request.origin)
    const buffers = mesh.chunks.flatMap(({ positions, normals, colors, glows }) => [
      positions.buffer,
      normals.buffer,
      colors.buffer,
      glows.buffer
    ])
    scope.postMessage({ kind: "mesh", mesh, town: plan.town }, [...buffers, mesh.lights.buffer])
  } catch (error) {
    scope.postMessage({ kind: "failed", message: error instanceof Error ? error.message : String(error) })
  }
}

scope.onmessage = (event) => {
  void answer(event.data)
}

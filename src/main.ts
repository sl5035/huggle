import mapUrl from "../data/washington-square.geojson?url"
import { SIGN_KINDS } from "./decor/shopfronts"
import type { MapRequest, MapResponse } from "./meshing/messages"
import { createSystemClock } from "./platform/clock"
import { startFrameLoop } from "./platform/frameLoop"
import { createCameraRig, streetMetersPerArtPixel } from "./render/cameraRig"
import { createEmptyScene, createMapScene } from "./render/mapScene"
import { createPixelRenderer } from "./render/pixelRenderer"
import { listenForViewInput } from "./ui/input"
import { mountOverlay } from "./ui/overlay"
import { t } from "./ui/strings"
import "./ui/style.css"

function start(canvas: HTMLCanvasElement, overlayRoot: HTMLElement): void {
  const clock = createSystemClock()
  const pixels = createPixelRenderer(canvas)
  const resize = (): void => pixels.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
  resize()
  window.addEventListener("resize", resize)
  const rig = createCameraRig({
    // Scene coordinates are measured from Washington Square Arch, so this starts the view on it.
    focus: { x: 0, z: 0 },
    metersPerArtPixel: streetMetersPerArtPixel(pixels.artSize)
  })
  let scene = createEmptyScene()
  let mapDrawn = false

  const overlay = mountOverlay(overlayRoot, {
    showFrameRate: import.meta.env.DEV,
    turn: (direction) => rig.turn(direction, clock.now())
  })
  const toArt = (css: number): number => css / pixels.cssPixelsPerArtPixel
  listenForViewInput(canvas, {
    drag: (rightCss, downCss) => rig.drag(toArt(rightCss), toArt(downCss)),
    zoom: (factor, rightCss, downCss) => rig.zoom(factor, toArt(rightCss), -toArt(downCss)),
    turn: (direction) => rig.turn(direction, clock.now())
  })

  const worker = new Worker(new URL("./mapWorker.ts", import.meta.url), { type: "module" })
  worker.onmessage = (event: MessageEvent<MapResponse>) => {
    const response = event.data
    if (response.kind === "mesh") {
      scene = createMapScene(response.mesh, pixels.metersPerArtPixel)
      rig.limitTo(response.mesh.bounds)
      overlay.mapLoaded()
    } else {
      console.error(response.message)
      overlay.mapFailed()
    }
    worker.terminate()
  }
  const signWords = Object.fromEntries(SIGN_KINDS.map((kind) => [kind, t(`sign.${kind}`)])) as MapRequest["signWords"]
  worker.postMessage({ url: mapUrl, signWords } satisfies MapRequest)

  startFrameLoop(clock, (timeMs) => {
    const shift = rig.update(timeMs)
    pixels.fitCamera(rig.camera, rig.metersPerArtPixel)
    pixels.render(scene, rig.camera, shift)
    overlay.frameDrawn(timeMs)
    // Screenshots wait for these: the first frame, then the first frame with the map in it.
    canvas.dataset["firstFrame"] ??= "drawn"
    if (!mapDrawn && scene.children.length > 0) {
      canvas.dataset["map"] = "drawn"
      mapDrawn = true
    }
  })
}

const canvas = document.querySelector<HTMLCanvasElement>("#scene")
const overlayRoot = document.querySelector<HTMLElement>("#overlay")
if (canvas === null || overlayRoot === null) {
  throw new Error("index.html must hold a canvas#scene and a div#overlay")
}
start(canvas, overlayRoot)

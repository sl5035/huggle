import { createSystemClock } from "./platform/clock"
import { startFrameLoop } from "./platform/frameLoop"
import { createCamera, fitCamera } from "./render/camera"
import { createPixelRenderer } from "./render/pixelRenderer"
import { createStandInScene } from "./render/standInScene"
import { mountOverlay } from "./ui/overlay"
import "./ui/style.css"

const canvas = document.querySelector<HTMLCanvasElement>("#scene")
const overlayRoot = document.querySelector<HTMLElement>("#overlay")
if (canvas === null || overlayRoot === null) {
  throw new Error("index.html must hold a canvas#scene and a div#overlay")
}

const clock = createSystemClock()
const pixels = createPixelRenderer(canvas)
const camera = createCamera()
const scene = createStandInScene()
const overlay = mountOverlay(overlayRoot, import.meta.env.DEV)

function resize(): void {
  pixels.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
  fitCamera(camera, pixels.artSize)
}
resize()
window.addEventListener("resize", resize)

startFrameLoop(clock, (timeMs) => {
  pixels.render(scene, camera)
  overlay.frameDrawn(timeMs)
  // Screenshots wait for this: before it, the canvas is blank.
  canvas.dataset["firstFrame"] ??= "drawn"
})

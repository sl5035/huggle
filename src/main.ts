import mapUrl from "../data/washington-square.geojson?url"
import { SIGN_KINDS } from "./decor/shopfronts"
import { busyness } from "./life/busyness"
import { createDaylight, daylightAt } from "./life/daylight"
import { fixedMoment, newYorkTime } from "./life/newYorkTime"
import { createRegion } from "./life/region"
import { parseLifeSettings } from "./life/settings"
import { createTown, type Town } from "./life/town"
import type { MapRequest, MapResponse } from "./meshing/messages"
import { createSystemClock, createWallClock } from "./platform/clock"
import { startFrameLoop } from "./platform/frameLoop"
import { createCameraRig, streetMetersPerArtPixel } from "./render/cameraRig"
import type { LifeLayer } from "./render/lifeLayer"
import { createEmptyScene, createMapScene, lightSky, type MapScene } from "./render/mapScene"
import { createPixelRenderer } from "./render/pixelRenderer"
import { listenForViewInput } from "./ui/input"
import { mountOverlay } from "./ui/overlay"
import { t } from "./ui/strings"
import "./ui/style.css"

/** The town is the same on every run: the same people, cars and pigeons in the same places. */
const TOWN_SEED = 1
/** A long pause, such as a hidden tab, moves the town on by no more than this. */
const LONGEST_STEP_SECONDS = 0.1
/** New York's clock is read this often, and the hour moved on by the wall clock in between. */
const HOUR_EVERY_MS = 10_000
const MS_PER_HOUR = 3_600_000

function start(canvas: HTMLCanvasElement, overlayRoot: HTMLElement): void {
  const clock = createSystemClock()
  const wallClock = createWallClock()
  const settings = parseLifeSettings(window.location.search)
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
  let map: MapScene | undefined
  let life: { town: Town; layer: LifeLayer } | undefined
  const view = createRegion()
  let lastFrameMs: number | undefined
  const fixedMs = fixedMoment(settings.date, settings.hour, wallClock.epochMs())
  const momentMs = (): number => fixedMs ?? wallClock.epochMs()
  let cityTime = newYorkTime(momentMs())
  let cityTimeMs = momentMs()
  let busy = busyness(cityTime.hour, cityTime.weekend)
  let hourReadMs = 0
  const daylight = createDaylight()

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
      map = createMapScene(response.mesh, pixels.metersPerArtPixel)
      scene = map.scene
      if (!settings.empty) life = { town: createTown(response.town, TOWN_SEED), layer: map.life }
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
    const nowMs = momentMs()
    if (fixedMs === undefined && timeMs - hourReadMs > HOUR_EVERY_MS) {
      cityTime = newYorkTime(nowMs)
      cityTimeMs = nowMs
      busy = busyness(cityTime.hour, cityTime.weekend)
      hourReadMs = timeMs
    }
    daylightAt(nowMs, cityTime.hour + (nowMs - cityTimeMs) / MS_PER_HOUR, daylight)
    if (map === undefined) lightSky(scene, daylight)
    else map.light(daylight)
    if (life !== undefined) {
      const stepSeconds = settings.still || lastFrameMs === undefined ? 0 : Math.min(LONGEST_STEP_SECONDS, (timeMs - lastFrameMs) / 1000)
      life.town.update(stepSeconds, rig.groundInView(pixels.artSize, view), busy)
      life.layer.draw(life.town.figures, life.town.figureCount)
      const { stats } = life.town
      // Tests read these: how many people and cars are simulated, and how many are beyond the margin (none).
      if (canvas.dataset["walkers"] !== `${stats.walkers}`) canvas.dataset["walkers"] = `${stats.walkers}`
      if (canvas.dataset["cars"] !== `${stats.cars}`) canvas.dataset["cars"] = `${stats.cars}`
      if (canvas.dataset["outside"] !== `${stats.outside}`) canvas.dataset["outside"] = `${stats.outside}`
    }
    lastFrameMs = timeMs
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

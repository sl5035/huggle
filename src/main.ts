import mapUrl from "../data/washington-square.geojson?url"
import { SIGN_KINDS } from "./decor/shopfronts"
import { busyness } from "./life/busyness"
import { createDaylight, daylightAt } from "./life/daylight"
import { fixedMoment, newYorkEpochMs, newYorkTime } from "./life/newYorkTime"
import { createRegion } from "./life/region"
import { parseLifeSettings } from "./life/settings"
import { createTown, type Town } from "./life/town"
import { approachWeather, NAMED_WEATHER, NEW_YORK_WEATHER_URL, readWeather, type Weather } from "./life/weather"
import type { MapRequest, MapResponse } from "./meshing/messages"
import { createSystemClock, createWallClock } from "./platform/clock"
import { startFrameLoop } from "./platform/frameLoop"
import { fetchJson } from "./platform/http"
import { createCameraRig, streetMetersPerArtPixel } from "./render/cameraRig"
import type { LifeLayer } from "./render/lifeLayer"
import { createEmptyScene, createMapScene, createSkyLight, type MapScene } from "./render/mapScene"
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
/** New York's weather is asked for this often: its stations report every few minutes to an hour. */
const WEATHER_EVERY_MS = 10 * 60_000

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
  // The moment the map is held at, from the address or the time slider; none while it follows New York's clock.
  let heldMs = fixedMoment(settings.date, settings.hour, wallClock.epochMs())
  const momentMs = (): number => heldMs ?? wallClock.epochMs()
  let cityTimeMs = momentMs()
  let cityTime = newYorkTime(cityTimeMs)
  let busy = busyness(cityTime.hour, cityTime.weekend)
  let hourReadMs = 0
  const readHour = (timeMs: number): void => {
    cityTimeMs = momentMs()
    cityTime = newYorkTime(cityTimeMs)
    busy = busyness(cityTime.hour, cityTime.weekend)
    hourReadMs = timeMs
  }
  const daylight = createDaylight()
  const lightSky = createSkyLight()
  const namedWeather = settings.weather === undefined ? undefined : NAMED_WEATHER[settings.weather]
  // The weather named in the address from the start; otherwise clear until New York's is read, which then rolls in.
  const weatherRead: Weather = { ...(namedWeather ?? NAMED_WEATHER.clear) }
  const weather: Weather = { ...weatherRead }
  let weatherAskedMs: number | undefined
  let lifeSeconds = 0
  const askForWeather = (): void => {
    void fetchJson(NEW_YORK_WEATHER_URL)
      .then((answer) => {
        const read = readWeather(answer, wallClock.epochMs())
        if (read !== undefined) Object.assign(weatherRead, read)
      })
      .catch(() => {
        // The weather is only scenery: offline, or with the service down, it stays as it was until the next ask.
      })
  }

  const overlay = mountOverlay(overlayRoot, {
    showFrameRate: import.meta.env.DEV,
    turn: (direction) => rig.turn(direction, clock.now()),
    pickHour: (hour) => {
      // An hour picked is held on the day shown, and the light and the streets change to it at once.
      heldMs = hour === undefined ? undefined : newYorkEpochMs(cityTime, hour)
      readHour(clock.now())
    }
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
    if (heldMs === undefined && timeMs - hourReadMs > HOUR_EVERY_MS) readHour(timeMs)
    if (namedWeather === undefined && (weatherAskedMs === undefined || timeMs - weatherAskedMs > WEATHER_EVERY_MS)) {
      weatherAskedMs = timeMs
      askForWeather()
    }
    approachWeather(weather, weatherRead, lastFrameMs === undefined ? 0 : (timeMs - lastFrameMs) / 1000)
    const stepSeconds = settings.still || lastFrameMs === undefined ? 0 : Math.min(LONGEST_STEP_SECONDS, (timeMs - lastFrameMs) / 1000)
    lifeSeconds += stepSeconds
    const hour = cityTime.hour + (nowMs - cityTimeMs) / MS_PER_HOUR
    daylightAt(nowMs, hour, daylight)
    overlay.showHour(hour, heldMs !== undefined)
    if (map === undefined) lightSky(scene, daylight, weather)
    else map.light(daylight, weather)
    pixels.fall(weather, daylight.night, lifeSeconds)
    if (life !== undefined) {
      life.town.update(stepSeconds, rig.groundInView(pixels.artSize, view), busy, weather)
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

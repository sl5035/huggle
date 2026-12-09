import { PALETTE } from "../art/palette"
import type { Place } from "../geo/places"
import { t } from "./strings"

export interface Overlay {
  frameDrawn(timeMs: number): void
  /** Shows the hour on the map's clocks it is lit for, and whether it holds an hour picked or follows the clock. */
  showHour(hour: number, held: boolean): void
  mapLoaded(): void
  mapFailed(): void
}

const FRAME_RATE_WINDOW_MS = 1000
const MINUTES_PER_DAY = 24 * 60
/** The time slider moves in quarter hours, up to the last of the day. */
const HOUR_STEP = 0.25

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag)
  created.className = className
  if (text !== undefined) created.textContent = text
  return created
}

/** The minute of the day an hour falls on, to the nearest minute: an hour past midnight comes round to the next day. */
function minuteOfDay(hour: number): number {
  return ((Math.round(hour * 60) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
}

/** An hour of the day, minutes as a fraction, as a twelve-hour clock shows it to the nearest minute: 13.5 is "1:30 pm". */
export function clockLabel(hour: number): string {
  const minutes = minuteOfDay(hour)
  const hours = Math.floor(minutes / 60)
  const values = { hour: hours % 12 === 0 ? 12 : hours % 12, minute: `${minutes % 60}`.padStart(2, "0") }
  return t(hours < 12 ? "time.am" : "time.pm", values)
}

/**
 * Puts the map's credit, the turn buttons, the time of day with a slider to pick another, and the loading message over
 * the scene, and when asked a frame-rate readout. pickHour is given the hour picked, or nothing to follow the clock again.
 */
export function mountOverlay(
  root: HTMLElement,
  options: {
    sources: Place["sources"]
    showFrameRate: boolean
    turn: (direction: 1 | -1) => void
    pickHour: (hour: number | undefined) => void
  }
): Overlay {
  for (const [name, color] of Object.entries(PALETTE)) {
    document.documentElement.style.setProperty(`--${name}`, color)
  }

  const global = options.sources === "global"
  const credit = element("a", "credit", t(global ? "attribution.openStreetMapAndOverture" : "attribution.openStreetMap"))
  // Overture's page credits OpenStreetMap too, and each source of its buildings and businesses.
  credit.href = global ? "https://docs.overturemaps.org/attribution/" : "https://www.openstreetmap.org/copyright"
  credit.target = "_blank"
  credit.rel = "noopener"

  const status = element("div", "status", t("map.loading"))
  status.setAttribute("role", "status")

  const turns = element("div", "turns")
  for (const [direction, glyph, label] of [
    [-1, "⟲", t("view.turnLeft")],
    [1, "⟳", t("view.turnRight")]
  ] as const) {
    const button = element("button", "turn", glyph)
    button.type = "button"
    button.setAttribute("aria-label", label)
    button.addEventListener("click", () => options.turn(direction))
    turns.append(button)
  }

  const time = element("div", "time")
  const hourShown = element("span", "time-of-day")
  const slider = element("input", "time-slider")
  slider.type = "range"
  slider.min = "0"
  slider.max = `${24 - HOUR_STEP}`
  slider.step = `${HOUR_STEP}`
  slider.setAttribute("aria-label", t("time.slider"))
  slider.addEventListener("input", () => options.pickHour(slider.valueAsNumber))
  const backToNow = element("button", "time-now", t("time.backToNow"))
  backToNow.type = "button"
  backToNow.hidden = true
  backToNow.addEventListener("click", () => options.pickHour(undefined))
  time.append(hourShown, slider, backToNow)
  root.append(credit, status, turns, time)

  const readout = element("div", "frame-rate")
  if (options.showFrameRate) root.append(readout)
  let windowStart = Number.NaN
  let frames = 0
  let minuteShown = Number.NaN
  return {
    frameDrawn(timeMs) {
      if (!options.showFrameRate) return
      if (Number.isNaN(windowStart)) windowStart = timeMs
      frames += 1
      const elapsed = timeMs - windowStart
      if (elapsed >= FRAME_RATE_WINDOW_MS) {
        readout.textContent = t("debug.framesPerSecond", { count: Math.round((frames * 1000) / elapsed) })
        windowStart = timeMs
        frames = 0
      }
    },
    showHour(hour, held) {
      const minute = minuteOfDay(hour)
      if (minute !== minuteShown) {
        const label = clockLabel(hour)
        hourShown.textContent = label
        slider.setAttribute("aria-valuetext", label)
        slider.value = `${minute / 60}`
        minuteShown = minute
      }
      if (backToNow.hidden === held) backToNow.hidden = !held
    },
    mapLoaded() {
      status.remove()
    },
    mapFailed() {
      status.textContent = t("map.failed")
    }
  }
}

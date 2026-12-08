import { PALETTE } from "../art/palette"
import { t } from "./strings"

export interface Overlay {
  frameDrawn(timeMs: number): void
  mapLoaded(): void
  mapFailed(): void
}

const FRAME_RATE_WINDOW_MS = 1000

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag)
  created.className = className
  if (text !== undefined) created.textContent = text
  return created
}

/** Puts the map's credit, the turn buttons and the loading message over the scene, and when asked a frame-rate readout. */
export function mountOverlay(root: HTMLElement, options: { showFrameRate: boolean; turn: (direction: 1 | -1) => void }): Overlay {
  for (const [name, color] of Object.entries(PALETTE)) {
    document.documentElement.style.setProperty(`--${name}`, color)
  }

  const credit = element("a", "credit", t("attribution.openStreetMap"))
  credit.href = "https://www.openstreetmap.org/copyright"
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
  root.append(credit, status, turns)

  const readout = element("div", "frame-rate")
  if (options.showFrameRate) root.append(readout)
  let windowStart = Number.NaN
  let frames = 0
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
    mapLoaded() {
      status.remove()
    },
    mapFailed() {
      status.textContent = t("map.failed")
    }
  }
}

import { PALETTE } from "../art/palette"
import { t } from "./strings"

export interface Overlay {
  frameDrawn(timeMs: number): void
}

const FRAME_RATE_WINDOW_MS = 1000

/** Puts the map's credit over the scene and, when asked, a frame-rate readout. */
export function mountOverlay(root: HTMLElement, showFrameRate: boolean): Overlay {
  for (const [name, color] of Object.entries(PALETTE)) {
    document.documentElement.style.setProperty(`--${name}`, color)
  }

  const credit = document.createElement("a")
  credit.className = "credit"
  credit.href = "https://www.openstreetmap.org/copyright"
  credit.target = "_blank"
  credit.rel = "noopener"
  credit.textContent = t("attribution.openStreetMap")
  root.append(credit)

  if (!showFrameRate) {
    return { frameDrawn: () => undefined }
  }
  const readout = document.createElement("div")
  readout.className = "frame-rate"
  root.append(readout)
  let windowStart = Number.NaN
  let frames = 0
  return {
    frameDrawn(timeMs) {
      if (Number.isNaN(windowStart)) {
        windowStart = timeMs
      }
      frames += 1
      const elapsed = timeMs - windowStart
      if (elapsed >= FRAME_RATE_WINDOW_MS) {
        readout.textContent = t("debug.framesPerSecond", { count: Math.round((frames * 1000) / elapsed) })
        windowStart = timeMs
        frames = 0
      }
    }
  }
}

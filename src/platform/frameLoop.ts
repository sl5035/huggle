import type { Clock } from "./clock"

export interface FrameLoop {
  stop(): void
}

/** Calls onFrame once per display frame with the clock's time, until stopped. */
export function startFrameLoop(clock: Clock, onFrame: (timeMs: number) => void): FrameLoop {
  let handle = 0
  const tick = (): void => {
    onFrame(clock.now())
    handle = requestAnimationFrame(tick)
  }
  handle = requestAnimationFrame(tick)
  return { stop: () => cancelAnimationFrame(handle) }
}

/** Milliseconds since an arbitrary start, for animation and frame timing. */
export interface Clock {
  now(): number
}

export function createSystemClock(): Clock {
  return { now: () => performance.now() }
}

/** The time of day as the device knows it, for the hour the town keeps. */
export interface WallClock {
  /** Milliseconds since 1970. */
  epochMs(): number
}

export function createWallClock(): WallClock {
  return { epochMs: () => Date.now() }
}

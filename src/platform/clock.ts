/** Milliseconds since an arbitrary start, for animation and frame timing. */
export interface Clock {
  now(): number
}

export function createSystemClock(): Clock {
  return { now: () => performance.now() }
}

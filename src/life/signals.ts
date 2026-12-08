import { hashUnit } from "./hash"

/** Seconds of each light, for each of a junction's two turns: green, then amber, then a moment of red both ways. */
export const SIGNAL_SECONDS = { green: 20, amber: 3, allRed: 2 } as const
const TURN_SECONDS = SIGNAL_SECONDS.green + SIGNAL_SECONDS.amber + SIGNAL_SECONDS.allRed
export const CYCLE_SECONDS = 2 * TURN_SECONDS

export type Light = "green" | "amber" | "red"

/** Each junction's lights start at their own point in the cycle, so a street's lights do not all change at once. */
export function junctionOffset(seed: number, junction: number): number {
  return hashUnit(seed, junction, 7) * CYCLE_SECONDS
}

/** Seconds since a turn's green began. Turn 0 goes first in the cycle, turn 1 half a cycle later. */
function secondsIntoTurn(group: number, timeSeconds: number, offsetSeconds: number): number {
  const cycle = (((timeSeconds + offsetSeconds) % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS
  return (cycle - (group === 0 ? 0 : TURN_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS
}

/** The light for one of a junction's two turns at a moment. */
export function lightAt(group: number, timeSeconds: number, offsetSeconds: number): Light {
  const own = secondsIntoTurn(group, timeSeconds, offsetSeconds)
  return own < SIGNAL_SECONDS.green ? "green" : own < SIGNAL_SECONDS.green + SIGNAL_SECONDS.amber ? "amber" : "red"
}

/** Seconds until the light for one of a junction's two turns next changes. */
export function secondsToChange(group: number, timeSeconds: number, offsetSeconds: number): number {
  const own = secondsIntoTurn(group, timeSeconds, offsetSeconds)
  if (own < SIGNAL_SECONDS.green) return SIGNAL_SECONDS.green - own
  if (own < SIGNAL_SECONDS.green + SIGNAL_SECONDS.amber) return SIGNAL_SECONDS.green + SIGNAL_SECONDS.amber - own
  return CYCLE_SECONDS - own
}

/** Whether people may step out across a street whose cars take this turn: only on its red, with time to reach the far side. */
export function mayCross(group: number, timeSeconds: number, offsetSeconds: number, crossingSeconds: number): boolean {
  return lightAt(group, timeSeconds, offsetSeconds) === "red" && secondsToChange(group, timeSeconds, offsetSeconds) >= crossingSeconds + 1
}

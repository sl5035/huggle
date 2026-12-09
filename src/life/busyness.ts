/** How busy the streets are through a weekday in New York, as a share of the rush hours: [hour, busyness], in order. */
const WEEKDAY: readonly (readonly [number, number])[] = [
  [0, 0.25],
  [5, 0.12],
  [7, 0.6],
  [8.5, 1],
  [10.5, 0.7],
  [12.5, 0.9],
  [15, 0.75],
  [17.5, 1],
  [19.5, 0.8],
  [22, 0.45],
  [24, 0.25]
]

/** A weekend sleeps in, fills the park in the afternoon and stays out late. */
const WEEKEND: readonly (readonly [number, number])[] = [
  [0, 0.4],
  [5, 0.1],
  [8, 0.2],
  [10.5, 0.55],
  [13, 0.9],
  [15, 1],
  [18, 0.9],
  [20.5, 0.8],
  [22.5, 0.6],
  [24, 0.4]
]

/** How busy the streets are at an hour of the day, on a weekday or at the weekend, from 0 to 1. */
export function busyness(hour: number, weekend: boolean): number {
  const day = weekend ? WEEKEND : WEEKDAY
  const wrapped = ((hour % 24) + 24) % 24
  for (let index = 1; index < day.length; index++) {
    const [toHour, to] = day[index] as readonly [number, number]
    const [fromHour, from] = day[index - 1] as readonly [number, number]
    if (wrapped <= toHour) return from + ((to - from) * (wrapped - fromHour)) / (toHour - fromHour)
  }
  return day[0]?.[1] ?? 0
}

/** How busy the streets are through a New York day, as a share of the rush hours: [hour, busyness], in order. */
const DAY: readonly (readonly [number, number])[] = [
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

/** How busy the streets are at an hour of the day, from 0 to 1. */
export function busyness(hour: number): number {
  const wrapped = ((hour % 24) + 24) % 24
  for (let index = 1; index < DAY.length; index++) {
    const [toHour, to] = DAY[index] as readonly [number, number]
    const [fromHour, from] = DAY[index - 1] as readonly [number, number]
    if (wrapped <= toHour) return from + ((to - from) * (wrapped - fromHour)) / (toHour - fromHour)
  }
  return DAY[0]?.[1] ?? 0
}

const NEW_YORK_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23"
})

/** The hour of the day in New York at a moment given in milliseconds since 1970, with minutes as a fraction. */
export function newYorkHour(epochMs: number): number {
  const parts = NEW_YORK_TIME.formatToParts(epochMs)
  const hour = Number(parts.find(({ type }) => type === "hour")?.value ?? 0)
  const minute = Number(parts.find(({ type }) => type === "minute")?.value ?? 0)
  return hour + minute / 60
}

/** A day on the calendar, its month counted from 1. */
export interface CalendarDate {
  year: number
  month: number
  day: number
}

/** A moment as New York's clocks show it: the date, the hour with minutes as a fraction, and whether it is Saturday or Sunday. */
export interface NewYorkTime extends CalendarDate {
  hour: number
  weekend: boolean
}

const HOUR_MS = 3_600_000

const NEW_YORK_CLOCK = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  weekday: "short",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23"
})

/** The date and time in New York at a moment given in milliseconds since 1970. */
export function newYorkTime(epochMs: number): NewYorkTime {
  const parts = NEW_YORK_CLOCK.formatToParts(epochMs)
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((each) => each.type === type)?.value ?? ""
  const weekday = part("weekday")
  return {
    year: Number(part("year")),
    month: Number(part("month")),
    day: Number(part("day")),
    hour: Number(part("hour")) + Number(part("minute")) / 60,
    weekend: weekday === "Sat" || weekday === "Sun"
  }
}

/** The moment New York's clocks show a date and an hour. */
export function newYorkEpochMs(date: CalendarDate, hour: number): number {
  const onLondonClock = Date.UTC(date.year, date.month - 1, date.day) + Math.round(hour * HOUR_MS)
  // New York runs four hours behind London's clock in summer and five in winter: the offset that reads back is right.
  const summer = onLondonClock + 4 * HOUR_MS
  const read = newYorkTime(summer)
  const readsBack = read.day === date.day && Math.abs(read.hour - hour) < 1 / 120
  return readsBack ? summer : onLondonClock + 5 * HOUR_MS
}

/** The moment a page holds to when it fixes a date or an hour, the rest taken from now in New York; none when it fixes neither. */
export function fixedMoment(date: CalendarDate | undefined, hour: number | undefined, nowMs: number): number | undefined {
  if (date === undefined && hour === undefined) return undefined
  const now = newYorkTime(nowMs)
  return newYorkEpochMs(date ?? now, hour ?? now.hour)
}

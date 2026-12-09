/** A day on the calendar, its month counted from 1. */
export interface CalendarDate {
  year: number
  month: number
  day: number
}

/** A moment as a place's clocks show it: the date, the hour with minutes as a fraction, and whether it is Saturday or Sunday. */
export interface LocalTime extends CalendarDate {
  hour: number
  weekend: boolean
}

/** The clocks of one time zone: what they show at a moment, and the moment they show a date and an hour. */
export interface LocalClock {
  timeAt(epochMs: number): LocalTime
  epochMsAt(date: CalendarDate, hour: number): number
}

const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000

/** The clocks of the time zone the IANA names, such as America/New_York. */
export function createLocalClock(timeZone: string): LocalClock {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23"
  })
  // What the clocks show at a moment, in whole hours and minutes.
  const read = (epochMs: number): CalendarDate & { hours: number; minutes: number; weekend: boolean } => {
    const parts = format.formatToParts(epochMs)
    const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((each) => each.type === type)?.value ?? ""
    const weekday = part("weekday")
    return {
      year: Number(part("year")),
      month: Number(part("month")),
      day: Number(part("day")),
      hours: Number(part("hour")),
      minutes: Number(part("minute")),
      weekend: weekday === "Sat" || weekday === "Sun"
    }
  }
  // How far the zone's clocks run ahead of London's at a moment, to the minute.
  const offsetMs = (epochMs: number): number => {
    const local = read(epochMs)
    const onLondonClock = Date.UTC(local.year, local.month - 1, local.day, local.hours, local.minutes)
    return onLondonClock - (epochMs - (((epochMs % MINUTE_MS) + MINUTE_MS) % MINUTE_MS))
  }
  return {
    timeAt: (epochMs) => {
      const { year, month, day, hours, minutes, weekend } = read(epochMs)
      return { year, month, day, hour: hours + minutes / 60, weekend }
    },
    epochMsAt: (date, hour) => {
      const onLondonClock = Date.UTC(date.year, date.month - 1, date.day) + Math.round(hour * HOUR_MS)
      // The offset at a first guess, then at the moment that guess gives: right on both sides of a change of clocks.
      const guess = onLondonClock - offsetMs(onLondonClock)
      return onLondonClock - offsetMs(guess)
    }
  }
}

/** The moment a page holds to when it fixes a date or an hour, the rest taken from now on clock; none when it fixes neither. */
export function fixedMoment(
  date: CalendarDate | undefined,
  hour: number | undefined,
  nowMs: number,
  clock: LocalClock
): number | undefined {
  if (date === undefined && hour === undefined) return undefined
  const now = clock.timeAt(nowMs)
  return clock.epochMsAt(date ?? now, hour ?? now.hour)
}

import type { TownPlan } from "../decor/plan"
import { createRandom } from "../platform/random"
import { createAmbient } from "./ambient"
import { createFigureBuffer, type Figure } from "./figure"
import { createRegion, growRegion, inRegion, type Region } from "./region"
import { createTraffic, type Traffic } from "./traffic"
import { createWalkers, type Walkers } from "./walkers"
import { idlerShare, outdoorShare, umbrellaShare, type Weather } from "./weather"

/** Beyond the edge of the view, the streets stay alive this far, so people and cars come in from off screen. */
export const MARGIN_METERS = 25
/** Every figure of a frame: the fullest, a whole map in view at a dry rush hour, draws about seven tenths of this. */
export const MOST_FIGURES = 6000
/** Tables, decks and blankets fill sooner than the sidewalks: all are taken once the streets are this busy. */
const IDLERS_FULL_AT = 0.8

/** What the town is doing this frame, counted for the page and for tests. */
export interface TownStats {
  walkers: number
  cars: number
  /** People and cars beyond the margin around the view: always none, as nothing there is simulated. */
  outside: number
  figures: number
}

export interface Town {
  readonly figures: readonly Figure[]
  readonly figureCount: number
  readonly stats: TownStats
  readonly walkers: Walkers
  readonly traffic: Traffic
  /**
   * Moves the town on by dt seconds around the ground the view shows, as busy as a share of the rush hours: fewer people
   * go out in rain or snow, and in rain most carry umbrellas.
   */
  update(dtSeconds: number, view: Region, busyness: number, weather: Readonly<Weather>): void
}

/** The life of the streets: people, cars, pets and weather in the part of the map near the view, from a seed. */
export function createTown(plan: TownPlan, seed: number): Town {
  const random = createRandom(seed)
  const walkers = createWalkers(plan.network, plan.doors, plan.benches, seed, random)
  const traffic = createTraffic(plan.network, seed, random)
  const ambient = createAmbient(plan, seed)
  const buffer = createFigureBuffer(MOST_FIGURES)
  const live = createRegion()
  const stats: TownStats = { walkers: 0, cars: 0, outside: 0, figures: 0 }
  let timeSeconds = 0

  return {
    get figures() {
      return buffer.figures
    },
    get figureCount() {
      return buffer.count
    },
    stats,
    walkers,
    traffic,
    update(dtSeconds, view, busyness, weather) {
      timeSeconds += dtSeconds
      growRegion(view, MARGIN_METERS, live)
      walkers.update(dtSeconds, timeSeconds, live, view, busyness * outdoorShare(weather))
      traffic.update(dtSeconds, timeSeconds, live, view, busyness)
      buffer.count = 0
      walkers.draw(buffer, umbrellaShare(weather))
      traffic.draw(buffer)
      ambient.draw(buffer, timeSeconds, live, Math.min(1, busyness / IDLERS_FULL_AT) * idlerShare(weather))
      stats.walkers = walkers.count
      stats.cars = traffic.count
      stats.outside = 0
      for (let index = 0; index < walkers.count; index++) {
        const walker = walkers.list[index]
        if (walker !== undefined && !inRegion(live, walker.x, walker.z)) stats.outside++
      }
      for (let index = 0; index < traffic.count; index++) {
        const car = traffic.list[index]
        if (car !== undefined && !inRegion(live, car.x, car.z)) stats.outside++
      }
      stats.figures = buffer.count
    }
  }
}

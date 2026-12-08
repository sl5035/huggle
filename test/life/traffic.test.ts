import { describe, expect, it } from "vitest"
import { createRandom } from "../../src/platform/random"
import { growRegion, inRegion, type Region } from "../../src/life/region"
import { CYCLE_SECONDS, lightAt } from "../../src/life/signals"
import { MARGIN_METERS } from "../../src/life/town"
import { type Car, createTraffic, HALF_LENGTH_METERS } from "../../src/life/traffic"
import { CROSSING_STREETS, distanceToStreets, EVERYWHERE, gridStreets, madeUpTown, regionAround } from "./madeUpTown"

const STEP_SECONDS = 1 / 60

/** Drives the cars of a town for a while at the busiest hour around a view, calling look after every step. */
function drive(
  streets: typeof CROSSING_STREETS,
  view: Region,
  seconds: number,
  look: (cars: readonly Car[], timeSeconds: number) => void
): ReturnType<typeof createTraffic> {
  const town = madeUpTown(streets)
  const traffic = createTraffic(town.network, 1, createRandom(1))
  const live = growRegion(view, MARGIN_METERS, { minX: 0, maxX: 0, minZ: 0, maxZ: 0 })
  for (let step = 1; step <= seconds / STEP_SECONDS; step++) {
    const time = step * STEP_SECONDS
    traffic.update(STEP_SECONDS, time, live, view, 1)
    look(traffic.list.slice(0, traffic.count), time)
  }
  return traffic
}

describe("createTraffic", () => {
  it("stops every car at its stop line while its light is red, and lets it on at green", () => {
    const lanes = madeUpTown(CROSSING_STREETS).network.lanes
    const traffic = createTraffic(madeUpTown(CROSSING_STREETS).network, 1, createRandom(1))
    const before = new Map<number, { path: number; onTurn: boolean; front: number }>()
    let crossings = 0
    let waitsAtRed = 0
    for (let step = 1; step <= 300 / STEP_SECONDS; step++) {
      const time = step * STEP_SECONDS
      traffic.update(STEP_SECONDS, time, EVERYWHERE, EVERYWHERE, 1)
      for (const car of traffic.list.slice(0, traffic.count)) {
        const lane = traffic.lanes[car.onTurn ? -1 : car.path]
        const front = car.distance + HALF_LENGTH_METERS[car.kind]
        const last = before.get(car.id)
        before.set(car.id, { path: car.path, onTurn: car.onTurn, front })
        if (lane !== undefined && lane.group >= 0 && car.speed < 0.1 && lane.track.length - front < 3) {
          if (lightAt(lane.group, time, lane.offset) === "red") waitsAtRed++
        }
        if (last === undefined || last.onTurn) continue
        const from = traffic.lanes[last.path]
        if (from === undefined || from.group < 0 || last.front > from.track.length) continue
        const crossed = car.onTurn || car.path !== last.path || front > from.track.length + 1e-9
        if (!crossed) continue
        crossings++
        expect(lightAt(from.group, time, from.offset), `car ${car.id} over the line of lane ${last.path} at ${time.toFixed(2)} s`).not.toBe(
          "red"
        )
      }
    }
    expect(lanes.length).toBe(8)
    expect(crossings).toBeGreaterThan(50)
    expect(waitsAtRed).toBeGreaterThan(1000)
  })

  it("keeps every car on the road, at a car's distance from the next", () => {
    const streets = gridStreets(300, 100)
    const wrong: string[] = []
    let seen = 0
    drive(streets, regionAround(0, 0, 150, 150), 120, (cars) => {
      for (const car of cars) {
        seen++
        if (distanceToStreets(streets, car.x, car.z) > 5)
          wrong.push(`car ${car.id} off the road at ${car.x.toFixed(1)}, ${car.z.toFixed(1)}`)
        if (car.onTurn) continue
        for (const other of cars) {
          if (other === car || other.onTurn || other.path !== car.path || other.distance < car.distance) continue
          const gap = other.distance - car.distance - HALF_LENGTH_METERS[car.kind] - HALF_LENGTH_METERS[other.kind]
          if (gap < -0.05) wrong.push(`cars ${car.id} and ${other.id} overlap by ${(-gap).toFixed(2)} m on lane ${car.path}`)
        }
      }
    })
    expect(wrong.slice(0, 5)).toEqual([])
    expect(seen).toBeGreaterThan(10_000)
  })

  it("never lets two cars cross a junction on paths that meet", () => {
    const network = madeUpTown(CROSSING_STREETS).network
    const wrong: string[] = []
    drive(CROSSING_STREETS, EVERYWHERE, 300, (cars) => {
      const turning = cars.filter((car) => car.onTurn)
      for (const car of turning) {
        for (const other of turning) {
          if (other.id <= car.id || network.turns[car.path]?.from === network.turns[other.path]?.from) continue
          const apart = Math.hypot(car.x - other.x, car.z - other.z)
          if (apart < 2) wrong.push(`cars ${car.id} and ${other.id} ${apart.toFixed(2)} m apart in the junction`)
        }
      }
    })
    expect(wrong.slice(0, 5)).toEqual([])
  })

  it("keeps the cars in view moving: none waits there longer than two turns of the lights", () => {
    const view = regionAround(0, 0, 60, 70)
    let longest = 0
    let moving = 0
    drive(gridStreets(600, 100), view, 600, (cars) => {
      for (const car of cars) {
        if (inRegion(view, car.x, car.z)) longest = Math.max(longest, car.waitedSeconds)
        if (car.speed > 1) moving++
      }
    })
    expect(longest).toBeLessThan(2 * CYCLE_SECONDS)
    expect(moving).toBeGreaterThan(10_000)
  })
})

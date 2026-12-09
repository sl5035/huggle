import { describe, expect, it } from "vitest"
import type { Figure } from "../../src/life/figure"
import { growRegion, inRegion, type Region } from "../../src/life/region"
import { createTown, MARGIN_METERS, type Town } from "../../src/life/town"
import { NAMED_WEATHER, type Weather } from "../../src/life/weather"
import { gridStreets, madeUpTown, regionAround } from "./madeUpTown"

const TOWN = madeUpTown(gridStreets(600, 100), {
  stoops: Array.from({ length: 40 }, (_, index) => ({ point: { x: -590 + index * 30, z: 9 }, height: 1.8, outward: { x: 0, z: -1 } }))
})
// The ground a 1280 × 800 window shows at street zoom: 427 × 267 art pixels at 0.15 m, looking down the grid at 16°.
const STREET_VIEW = regionAround(0, 0, 42, 47)

function run(town: Town, view: Region, seconds: number, busyness = 1, weather: Weather = NAMED_WEATHER.clear): void {
  for (let step = 0; step < seconds * 60; step++) town.update(1 / 60, view, busyness, weather)
}

function everyoneIn(town: Town, region: Region): boolean {
  const walkers = town.walkers.list.slice(0, town.walkers.count)
  const cars = town.traffic.list.slice(0, town.traffic.count)
  return [...walkers, ...cars].every(({ x, z }) => inRegion(region, x, z))
}

describe("createTown", () => {
  it("simulates only the view and a margin round it, wherever the view goes", () => {
    const town = createTown(TOWN, 1)
    run(town, STREET_VIEW, 30)
    expect(town.stats.walkers).toBeGreaterThan(30)
    expect(town.stats.cars).toBeGreaterThan(5)
    expect(town.stats.outside).toBe(0)
    expect(everyoneIn(town, growRegion(STREET_VIEW, MARGIN_METERS, regionAround(0, 0, 0, 0)))).toBe(true)

    const elsewhere = regionAround(400, -300, 42, 47)
    run(town, elsewhere, 1)
    expect(town.stats.outside).toBe(0)
    expect(everyoneIn(town, growRegion(elsewhere, MARGIN_METERS, regionAround(0, 0, 0, 0)))).toBe(true)
    expect(town.stats.walkers).toBeGreaterThan(30)
  })

  it("simulates more of the town as the view widens, up to a full crowd and no further", () => {
    const counts = [1, 3, 10].map((times) => {
      const town = createTown(TOWN, 1)
      run(town, regionAround(0, 0, 42 * times, 47 * times), 5)
      return { walkers: town.stats.walkers, cars: town.stats.cars }
    })
    expect(counts[0]?.walkers).toBeLessThan(counts[1]?.walkers ?? 0)
    expect(counts[0]?.cars).toBeLessThan(counts[1]?.cars ?? 0)
    expect(counts[2]?.walkers).toBeLessThanOrEqual(900)
    expect(counts[2]?.cars).toBeLessThanOrEqual(300)
  })

  it("draws the same town from the same seed, frame for frame", () => {
    const figuresOf = (town: Town): Figure[] => town.figures.slice(0, town.figureCount).map((figure) => ({ ...figure }))
    const first = createTown(TOWN, 7)
    const second = createTown(TOWN, 7)
    run(first, STREET_VIEW, 20)
    run(second, STREET_VIEW, 20)
    expect(figuresOf(first).length).toBeGreaterThan(50)
    expect(figuresOf(second)).toEqual(figuresOf(first))
    const other = createTown(TOWN, 8)
    run(other, STREET_VIEW, 20)
    expect(figuresOf(other)).not.toEqual(figuresOf(first))
  })

  it("is as busy as it is told to be, from the quiet before dawn to the rush", () => {
    const at = (busyness: number): Town => {
      const town = createTown(TOWN, 1)
      run(town, STREET_VIEW, 1, busyness)
      return town
    }
    expect(at(0.15).stats.walkers * 3).toBeLessThan(at(1).stats.walkers)
    expect(at(0.15).stats.cars * 2).toBeLessThan(at(1).stats.cars)
  })

  it("sends people indoors in rain and snow, and opens umbrellas over most of those out in rain", () => {
    const outIn = (weather: Weather): Town => {
      const town = createTown(TOWN, 1)
      run(town, STREET_VIEW, 1, 1, weather)
      return town
    }
    const clear = outIn(NAMED_WEATHER.clear)
    const rain = outIn(NAMED_WEATHER.rain)
    const snow = outIn(NAMED_WEATHER.snow)
    expect(rain.stats.walkers).toBeLessThan(clear.stats.walkers * 0.75)
    expect(snow.stats.walkers).toBeLessThan(clear.stats.walkers * 0.9)
    expect(snow.stats.walkers).toBeGreaterThan(rain.stats.walkers)
    expect(rain.stats.cars).toBe(clear.stats.cars)

    const kinds = (town: Town, kind: Figure["kind"]): Figure[] =>
      town.figures.slice(0, town.figureCount).filter((figure) => figure.kind === kind)
    expect(kinds(clear, "umbrella")).toHaveLength(0)
    expect(kinds(snow, "umbrella")).toHaveLength(0)
    const people = [...kinds(rain, "walker"), ...kinds(rain, "sitter")]
    const umbrellas = kinds(rain, "umbrella")
    expect(umbrellas.length).toBeGreaterThan(people.length * 0.7)
    expect(umbrellas.length).toBeLessThan(people.length)
    // Each is held over someone, where they stand and facing their way.
    for (const umbrella of umbrellas) {
      const holder = people.find(({ x, z }) => x === umbrella.x && z === umbrella.z)
      expect(holder?.y).toBe(umbrella.y)
      expect(holder?.heading).toBe(umbrella.heading)
    }
  })

  it("fills its tables and blankets by the time the streets are four fifths busy, and empties them in rain and snow", () => {
    // Two hundred seats in the view, and no bench for a walker to sit on: everyone sitting is one of them.
    const idlers = Array.from({ length: 200 }, (_, index) => ({
      x: -38 + (index % 20) * 4,
      y: 0.5,
      z: -36 + Math.floor(index / 20) * 8,
      facing: { x: 0, z: 1 },
      sits: true
    }))
    const plan = madeUpTown(gridStreets(600, 100), { idlers })
    const sitting = (busyness: number, weather: Weather = NAMED_WEATHER.clear): number => {
      const town = createTown(plan, 1)
      town.update(0, STREET_VIEW, busyness, weather)
      return town.figures.slice(0, town.figureCount).filter(({ kind }) => kind === "sitter").length
    }
    expect(sitting(0)).toBe(0)
    expect(sitting(0.8)).toBe(200)
    expect(sitting(1)).toBe(200)
    const half = sitting(0.4)
    expect(half).toBeGreaterThan(80)
    expect(half).toBeLessThan(120)
    // Nobody keeps a seat in steady rain or snow, and half do in a drizzle.
    expect(sitting(1, NAMED_WEATHER.rain)).toBe(0)
    expect(sitting(1, NAMED_WEATHER.snow)).toBe(0)
    const drizzle = sitting(1, { clouds: 1, rain: 0.2, snow: 0, fog: 0 })
    expect(drizzle).toBeGreaterThan(80)
    expect(drizzle).toBeLessThan(120)
  })

  it("holds everything still when no time passes", () => {
    const town = createTown(TOWN, 1)
    town.update(0, STREET_VIEW, 0.85, NAMED_WEATHER.rain)
    const before = town.figures.slice(0, town.figureCount).map((figure) => ({ ...figure }))
    for (let frame = 0; frame < 30; frame++) town.update(0, STREET_VIEW, 0.85, NAMED_WEATHER.rain)
    expect(town.figures.slice(0, town.figureCount).map((figure) => ({ ...figure }))).toEqual(before)
  })
})

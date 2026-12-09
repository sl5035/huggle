import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { FIGURE_LIGHTS, FIGURES } from "../../src/art/figures"
import { planCity } from "../../src/decor/city"
import { PLACE_NAMES, PLACES } from "../../src/geo/places"
import { createProjection } from "../../src/geo/projection"
import { createTown, MOST_FIGURES } from "../../src/life/town"
import { NAMED_WEATHER } from "../../src/life/weather"
import { parseMapArea } from "../../src/map/schema"
import { MOST_BOXES } from "../../src/render/lifeLayer"
import { MOST_MOVING_LIGHTS } from "../../src/render/lightLayer"

describe("the fullest frame", () => {
  it("is drawn from room for 6000 figures, 60 000 boxes and 1024 lights that move", () => {
    expect(MOST_FIGURES).toBe(6000)
    expect(MOST_BOXES).toBe(60_000)
    expect(MOST_MOVING_LIGHTS).toBe(1024)
  })

  // A figure that does not fit is not drawn, and the last to be drawn are the signals, the steam and the pigeons.
  it.each(PLACE_NAMES)("of %s fits, with its whole map in view at the busiest hour, in sun, rain and snow", (name) => {
    const place = PLACES[name]
    const area = parseMapArea(JSON.parse(readFileSync(`data/${name}.geojson`, "utf8")))
    const { town: plan } = planCity(area, place.origin, place.region)
    const projection = createProjection(place.origin)
    const [west, south, east, north] = area.area.bbox
    const southWest = projection.toGround({ lon: west, lat: south })
    const northEast = projection.toGround({ lon: east, lat: north })
    const whole = { minX: southWest.x, maxX: northEast.x, minZ: northEast.z, maxZ: southWest.z }
    for (const weather of [NAMED_WEATHER.clear, NAMED_WEATHER.rain, NAMED_WEATHER.snow]) {
      const town = createTown(plan, 1)
      // Ten seconds, by when the streets have filled.
      for (let step = 0; step < 300; step++) town.update(1 / 30, whole, 1, weather)
      const figures = town.figures.slice(0, town.figureCount)
      const boxes = figures.reduce((sum, { kind, variant }) => sum + ((FIGURES[kind][variant] ?? FIGURES[kind][0])?.length ?? 0), 0)
      const lights = figures.reduce((sum, { kind }) => sum + (FIGURE_LIGHTS[kind]?.length ?? 0), 0)
      expect(town.stats.walkers).toBeGreaterThan(500)
      // Short of full: nothing was left out, so the boxes and lights counted are all there are.
      expect(figures.length).toBeLessThan(MOST_FIGURES)
      expect(boxes).toBeLessThanOrEqual(MOST_BOXES)
      expect(lights).toBeLessThanOrEqual(MOST_MOVING_LIGHTS)
    }
  })
})

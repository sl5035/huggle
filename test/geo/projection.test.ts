import { describe, expect, it } from "vitest"
import { createProjection, type LonLat, WASHINGTON_SQUARE_ARCH } from "../../src/geo/projection"

const projection = createProjection(WASHINGTON_SQUARE_ARCH)

/** Great-circle distance in metres, the reference the flat projection is held to. */
function haversineMeters(a: LonLat, b: LonLat): number {
  const radians = Math.PI / 180
  const dLat = (b.lat - a.lat) * radians
  const dLon = (b.lon - a.lon) * radians
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLon / 2) ** 2
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(h))
}

describe("createProjection", () => {
  it("puts the origin at the centre of the scene", () => {
    expect(projection.toGround(WASHINGTON_SQUARE_ARCH)).toEqual({ x: 0, z: 0 })
  })

  it("points north to -z and east to +x", () => {
    const north = projection.toGround({ lon: WASHINGTON_SQUARE_ARCH.lon, lat: WASHINGTON_SQUARE_ARCH.lat + 0.001 })
    const east = projection.toGround({ lon: WASHINGTON_SQUARE_ARCH.lon + 0.001, lat: WASHINGTON_SQUARE_ARCH.lat })
    expect(north.z).toBeCloseTo(-111.19, 1)
    expect(north.x).toBe(0)
    expect(east.x).toBeCloseTo(84.29, 1)
    expect(east.z).toBe(0)
  })

  it("comes back to the same longitude and latitude", () => {
    const sheridanSquare = { lon: -74.0026, lat: 40.733 }
    const back = projection.toLonLat(projection.toGround(sheridanSquare))
    expect(back.lon).toBeCloseTo(sheridanSquare.lon, 12)
    expect(back.lat).toBeCloseTo(sheridanSquare.lat, 12)
  })

  it.each([
    ["Sheridan Square", { lon: -74.0026, lat: 40.733 }],
    ["Union Square", { lon: -73.9903, lat: 40.7359 }],
    ["5 km north-east", { lon: -73.955, lat: 40.763 }]
  ])("keeps the distance to %s within 0.1%% of the great-circle distance", (_name, place) => {
    const ground = projection.toGround(place)
    const flatMeters = Math.hypot(ground.x, ground.z)
    const trueMeters = haversineMeters(WASHINGTON_SQUARE_ARCH, place)
    expect(Math.abs(flatMeters - trueMeters) / trueMeters).toBeLessThan(0.001)
  })
})

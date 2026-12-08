import { describe, expect, it } from "vitest"
import { buildMapMesh, squashedHeight } from "../../src/meshing/mapMesh"
import { MAP_AREA_SCHEMA } from "../../src/map/schema"

describe("squashedHeight", () => {
  it("keeps low buildings near their height and shortens tall ones much more", () => {
    expect(squashedHeight(10)).toBeGreaterThan(8)
    expect(squashedHeight(10)).toBeLessThan(10)
    expect(squashedHeight(85) / 85).toBeLessThan(0.45)
    expect(squashedHeight(20)).toBeGreaterThan(squashedHeight(19))
  })
})

describe("buildMapMesh", () => {
  const area = MAP_AREA_SCHEMA.parse({
    type: "FeatureCollection",
    area: { name: "test", bbox: [-73.998, 40.7305, -73.996, 40.7318], sources: ["made up for a test"] },
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-73.9972, 40.7311],
              [-73.997, 40.7311],
              [-73.997, 40.7312],
              [-73.9972, 40.7312],
              [-73.9972, 40.7311]
            ]
          ]
        },
        properties: { kind: "building", id: "way/1", heightMeters: 20, tags: {} }
      },
      {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [
            [-73.9975, 40.731],
            [-73.9965, 40.731]
          ]
        },
        properties: { kind: "road", id: "way/2", highway: "residential", tags: {} }
      }
    ]
  })

  it("puts the area's corners where the projection does, and its building at the drawn height", () => {
    const { arrays, bounds } = buildMapMesh(area)
    expect(bounds.minX).toBeLessThan(0)
    expect(bounds.maxX).toBeGreaterThan(0)
    expect(bounds.minZ).toBeLessThan(bounds.maxZ)
    expect(arrays.positions.length % 9).toBe(0)
    expect(arrays.normals.length).toBe(arrays.positions.length)
    expect(arrays.colors.length).toBe(arrays.positions.length)
    let tallest = 0
    for (let index = 1; index < arrays.positions.length; index += 3) tallest = Math.max(tallest, arrays.positions[index] ?? 0)
    expect(tallest).toBeCloseTo(squashedHeight(20), 4)
  })

  it("draws the same building in the same colour every time", () => {
    expect(buildMapMesh(area).arrays.colors).toEqual(buildMapMesh(area).arrays.colors)
  })
})

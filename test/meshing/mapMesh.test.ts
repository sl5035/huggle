import { describe, expect, it } from "vitest"
import { squashedHeight } from "../../src/decor/buildings"
import { planCity } from "../../src/decor/city"
import { SIGN_KINDS } from "../../src/decor/shopfronts"
import { buildMapMesh, type SignWords } from "../../src/meshing/mapMesh"
import { building, madeUpArea, place, rectangle, road } from "../decor/madeUpArea"

const SIGN_WORDS = Object.fromEntries(SIGN_KINDS.map((kind) => [kind, kind.toUpperCase()])) as SignWords
const CHUNK_METERS = 100

// A street, a building on it with a cafe inside, and a second building over 100 m away, in another chunk.
const AREA = madeUpArea([
  road("way/1", "residential", [
    { x: -90, z: 0 },
    { x: 90, z: 0 }
  ]),
  building("way/10", rectangle(0, -20, 16, -8), 20),
  building("way/11", rectangle(-80, -40, -70, -30), 9),
  place("node/20", { x: 4, z: -10 }, { amenity: "cafe" })
])

describe("buildMapMesh", () => {
  const mesh = buildMapMesh(AREA, planCity(AREA), SIGN_WORDS)

  it("puts the area's corners where the projection does", () => {
    expect(mesh.bounds.minX).toBeCloseTo(-100, 6)
    expect(mesh.bounds.maxX).toBeCloseTo(100, 6)
    expect(mesh.bounds.minZ).toBeCloseTo(-100, 6)
    expect(mesh.bounds.maxZ).toBeCloseTo(100, 6)
  })

  it("sorts every triangle into the 100 m cell of the ground its first corner lies in, one chunk a cell", () => {
    const cells = new Set<string>()
    for (const { positions, normals, colors } of mesh.chunks) {
      expect(positions.length % 9).toBe(0)
      expect(positions.length).toBeGreaterThan(0)
      expect(normals.length).toBe(positions.length)
      expect(colors.length).toBe(positions.length)
      const chunkCells = new Set<string>()
      for (let index = 0; index < positions.length; index += 9) {
        chunkCells.add(`${Math.floor((positions[index] ?? 0) / CHUNK_METERS)},${Math.floor((positions[index + 2] ?? 0) / CHUNK_METERS)}`)
      }
      expect(chunkCells.size).toBe(1)
      const [cell] = chunkCells
      expect(cells.has(cell ?? "")).toBe(false)
      cells.add(cell ?? "")
    }
    expect(cells.size).toBeGreaterThanOrEqual(4)
  })

  it("draws the building's roof at its drawn height", () => {
    const roofHeight = Math.fround(squashedHeight(20))
    let roofTriangles = 0
    for (const { positions, normals } of mesh.chunks) {
      for (let index = 0; index < positions.length; index += 9) {
        const flatAtRoof = [1, 4, 7].every((offset) => positions[index + offset] === roofHeight)
        if (flatAtRoof && normals[index + 1] === 1) roofTriangles++
      }
    }
    expect(roofTriangles).toBeGreaterThanOrEqual(2)
  })

  it("paints the street's 30 centre-line dashes a centimetre above the asphalt", () => {
    const road = Math.fround(0.06)
    const paint = Math.fround(0.07)
    const flatAt = (height: number): number =>
      mesh.chunks.reduce((sum, { positions }) => {
        let count = 0
        for (let index = 0; index < positions.length; index += 9) {
          if ([1, 4, 7].every((offset) => positions[index + offset] === height)) count++
        }
        return sum + count
      }, 0)
    expect(flatAt(road)).toBeGreaterThan(0)
    expect(flatAt(paint)).toBe(30 * 2)
  })

  it("draws the same map in the same triangles and colours every time", () => {
    const again = buildMapMesh(AREA, planCity(AREA), SIGN_WORDS)
    expect(again.chunks).toEqual(mesh.chunks)
  })

  it("writes the sign's word: a longer word draws more letters", () => {
    const count = (words: SignWords): number =>
      buildMapMesh(AREA, planCity(AREA), words).chunks.reduce((sum, chunk) => sum + chunk.positions.length, 0)
    expect(count({ ...SIGN_WORDS, cafe: "CAFE CAFE" })).toBeGreaterThan(count(SIGN_WORDS))
  })
})

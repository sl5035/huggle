import { describe, expect, it } from "vitest"
import { WASHINGTON_SQUARE_ARCH } from "../../src/geo/projection"
import { squashedHeight } from "../../src/decor/buildings"
import { planCity } from "../../src/decor/city"
import { SIGN_KINDS } from "../../src/decor/shopfronts"
import { NIGHT_LIGHTS, TONES, type ToneName } from "../../src/art/tones"
import { PALETTE } from "../../src/art/palette"
import { linearColor } from "../../src/meshing/color"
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
  const mesh = buildMapMesh(AREA, planCity(AREA, WASHINGTON_SQUARE_ARCH, "newYork"), SIGN_WORDS, WASHINGTON_SQUARE_ARCH)

  it("puts the area's corners where the projection does", () => {
    expect(mesh.bounds.minX).toBeCloseTo(-100, 6)
    expect(mesh.bounds.maxX).toBeCloseTo(100, 6)
    expect(mesh.bounds.minZ).toBeCloseTo(-100, 6)
    expect(mesh.bounds.maxZ).toBeCloseTo(100, 6)
  })

  it("sorts every triangle into the 100 m cell of the ground its first corner lies in, one chunk a cell", () => {
    const cells = new Set<string>()
    for (const { positions, normals, colors, glows } of mesh.chunks) {
      expect(positions.length % 9).toBe(0)
      expect(positions.length).toBeGreaterThan(0)
      expect(normals.length).toBe(positions.length)
      expect(colors.length).toBe(positions.length)
      expect(glows.length * 3).toBe(positions.length)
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

  it("lights every window at its own share of lit windows after dark, the shop's glass all night, and nothing else", () => {
    const keyOf = (red: number, green: number, blue: number): string => [red, green, blue].map((channel) => Math.fround(channel)).join(",")
    const toneKey = (name: ToneName): string => {
      const tone: { base: keyof typeof PALETTE; toward?: keyof typeof PALETTE; amount?: number } = TONES[name]
      const [red, green, blue] = linearColor(
        PALETTE[tone.base],
        tone.toward === undefined ? undefined : PALETTE[tone.toward],
        tone.amount ?? 0
      )
      return keyOf(red, green, blue)
    }
    const glowsByTone = new Map<string, number[]>()
    for (const { colors, glows } of mesh.chunks) {
      for (let vertex = 0; vertex < glows.length; vertex++) {
        const key = keyOf(colors[vertex * 3] ?? 0, colors[vertex * 3 + 1] ?? 0, colors[vertex * 3 + 2] ?? 0)
        const list = glowsByTone.get(key) ?? []
        list.push(glows[vertex] ?? 0)
        glowsByTone.set(key, list)
      }
    }
    const windows = glowsByTone.get(toneKey("glass")) ?? []
    expect(windows.length).toBeGreaterThan(100)
    expect(windows.every((glow) => glow > 0 && glow < 255)).toBe(true)
    expect(new Set(windows).size).toBeGreaterThan(10)
    const shopGlass = glowsByTone.get(toneKey("glassShop")) ?? []
    expect(shopGlass.length).toBeGreaterThan(0)
    expect(shopGlass.every((glow) => glow === 1)).toBe(true)
    const lights = new Set([toneKey("glass"), ...(Object.keys(NIGHT_LIGHTS) as ToneName[]).map(toneKey)])
    const dark = [...glowsByTone].filter(([key]) => !lights.has(key)).flatMap(([, glows]) => glows)
    expect(dark.length).toBeGreaterThan(1000)
    expect(dark.every((glow) => glow === 0)).toBe(true)
  })

  it("lights a lamp's head in its own colour all night, and not its post", () => {
    const plan = planCity(AREA, WASHINGTON_SQUARE_ARCH, "newYork")
    const lampOnly = { ...plan, walls: [], roofs: [], blocks: [], signs: [], paint: [] }
    lampOnly.props = [{ model: "lamp", x: 0, y: 0, z: 30, front: { x: 0, z: -1 }, scale: 1 }]
    const glowsByHeight: number[] = []
    for (const { positions, glows } of buildMapMesh(AREA, lampOnly, SIGN_WORDS, WASHINGTON_SQUARE_ARCH).chunks) {
      for (let vertex = 0; vertex < glows.length; vertex++) {
        if ((glows[vertex] ?? 0) > 0) glowsByHeight.push(positions[vertex * 3 + 1] ?? 0, glows[vertex] ?? 0)
      }
    }
    const heights = glowsByHeight.filter((_, index) => index % 2 === 0)
    expect(heights.length).toBeGreaterThan(0)
    // The lamp's head runs from 3.4 m to 4 m up its post.
    expect(heights.every((height) => height >= 3.39 && height <= 4.01)).toBe(true)
    expect(glowsByHeight.filter((_, index) => index % 2 === 1).every((glow) => glow === 255)).toBe(true)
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
    const again = buildMapMesh(AREA, planCity(AREA, WASHINGTON_SQUARE_ARCH, "newYork"), SIGN_WORDS, WASHINGTON_SQUARE_ARCH)
    expect(again.chunks).toEqual(mesh.chunks)
  })

  it("writes the sign's word: a longer word draws more letters", () => {
    const count = (words: SignWords): number =>
      buildMapMesh(AREA, planCity(AREA, WASHINGTON_SQUARE_ARCH, "newYork"), words, WASHINGTON_SQUARE_ARCH).chunks.reduce(
        (sum, chunk) => sum + chunk.positions.length,
        0
      )
    expect(count({ ...SIGN_WORDS, cafe: "CAFE CAFE" })).toBeGreaterThan(count(SIGN_WORDS))
  })
})

describe("buildMapMesh, under a pitched roof", () => {
  const area = madeUpArea([
    road("way/1", "residential", [
      { x: -90, z: 0 },
      { x: 90, z: 0 }
    ]),
    building("way/10", rectangle(0, -16, 8, -6), 7, { building: "house" })
  ])
  const plan = planCity(area, WASHINGTON_SQUARE_ARCH, "japan")
  const mesh = buildMapMesh(area, plan, SIGN_WORDS, WASHINGTON_SQUARE_ARCH)
  const corners = mesh.chunks.flatMap(({ positions, normals }) =>
    Array.from({ length: positions.length / 3 }, (_, index) => ({
      y: positions[index * 3 + 1] ?? 0,
      up: normals[index * 3 + 1] ?? 0
    }))
  )

  it("draws slopes from the eaves to the ridge in place of the flat roof", () => {
    const roof = plan.roofs[0]
    const pitch = roof?.pitch
    if (roof === undefined || pitch === undefined) throw new Error("no pitched roof planned")
    const slopes = corners.filter(({ up }) => up > 0.1 && up < 0.99)
    expect(slopes.length).toBeGreaterThanOrEqual(12)
    expect(Math.max(...slopes.map(({ y }) => y))).toBeCloseTo(roof.height + pitch.rise, 4)
    expect(Math.min(...slopes.map(({ y }) => y))).toBeCloseTo(roof.height - (pitch.rise / pitch.halfWidth) * pitch.eave, 4)
    expect(corners.filter(({ y, up }) => up > 0.99 && Math.abs(y - roof.height) < 1e-3)).toEqual([])
  })
})

import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { PLACE_NAMES, PLACES } from "../../src/geo/places"
import { WASHINGTON_SQUARE_ARCH } from "../../src/geo/projection"
import { squashedHeight } from "../../src/decor/buildings"
import { planCity } from "../../src/decor/city"
import type { CityPlan, WallFrame } from "../../src/decor/plan"
import { SIGN_KINDS } from "../../src/decor/shopfronts"
import { NEON_TONES, NIGHT_LIGHTS, type ToneName } from "../../src/art/tones"
import { neonGlow, signGlow, toneLinear, WINDOW_GLOWS } from "../../src/meshing/color"
import { LIGHT_FLOATS, packLights } from "../../src/meshing/lights"
import { parseMapArea } from "../../src/map/schema"
import { buildMapMesh, type MapMesh, type SignWords } from "../../src/meshing/mapMesh"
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

const keyOf = (red: number, green: number, blue: number): string => [red, green, blue].map((channel) => Math.fround(channel)).join(",")
const toneKey = (name: ToneName): string => keyOf(...toneLinear(name))

/** The glow of every corner of a mesh, listed under its colour. */
function glowsByColor(mesh: MapMesh): Map<string, number[]> {
  const byColor = new Map<string, number[]>()
  for (const { colors, glows } of mesh.chunks) {
    for (let vertex = 0; vertex < glows.length; vertex++) {
      const key = keyOf(colors[vertex * 3] ?? 0, colors[vertex * 3 + 1] ?? 0, colors[vertex * 3 + 2] ?? 0)
      const list = byColor.get(key) ?? []
      list.push(glows[vertex] ?? 0)
      byColor.set(key, list)
    }
  }
  return byColor
}

describe("buildMapMesh", () => {
  const plan = planCity(AREA, WASHINGTON_SQUARE_ARCH, "newYork")
  const mesh = buildMapMesh(AREA, plan, SIGN_WORDS, WASHINGTON_SQUARE_ARCH)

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

  it("lights every window at its own share of lit windows after dark, the shop's glass all night, and nothing else but signs", () => {
    // A lit sign keeps its colour by day, which a wall may share: the street is drawn here with its signs taken down.
    const isNeon = (tone: ToneName): boolean => NEON_TONES.some((neon) => neon === tone)
    const unsigned = { ...plan, signs: [], blocks: plan.blocks.filter(({ tone, lit }) => lit === undefined && !isNeon(tone)) }
    expect(unsigned.blocks.length).toBeLessThan(plan.blocks.length)
    const glows = glowsByColor(buildMapMesh(AREA, unsigned, SIGN_WORDS, WASHINGTON_SQUARE_ARCH))
    const windows = glows.get(toneKey("glass")) ?? []
    expect(windows.length).toBeGreaterThan(100)
    expect(windows.every((glow) => glow > 0 && glow <= WINDOW_GLOWS)).toBe(true)
    expect(new Set(windows).size).toBeGreaterThan(10)
    const shopGlass = glows.get(toneKey("glassShop")) ?? []
    expect(shopGlass.length).toBeGreaterThan(0)
    expect(shopGlass.every((glow) => glow === 1)).toBe(true)
    const lights = new Set([toneKey("glass"), ...(Object.keys(NIGHT_LIGHTS) as ToneName[]).map(toneKey)])
    const dark = [...glows].filter(([key]) => !lights.has(key)).flatMap(([, list]) => list)
    expect(dark.length).toBeGreaterThan(1000)
    expect(dark.every((glow) => glow === 0)).toBe(true)
  })

  it("lights a sign's letters and a lightbox's board in their neon all night, a tube in its own, each its colour by day", () => {
    const frame: WallFrame = { from: { x: 0, z: 30 }, to: { x: 6, z: 30 }, length: 6, along: { x: 1, z: 0 }, outward: { x: 0, z: 1 } }
    const board = { frame, along: [1, 5], height: [3, 4], out: [0, 0.2] } as const
    /** Each colour that glows, with its glow, on a map with nothing on it but these. */
    const glowing = (parts: Partial<CityPlan>): string[] => {
      const only = { ...plan, walls: [], roofs: [], blocks: [], props: [], signs: [], paint: [], ...parts }
      const glows = glowsByColor(buildMapMesh(AREA, only, SIGN_WORDS, WASHINGTON_SQUARE_ARCH))
      return [...glows].flatMap(([key, list]) => [...new Set(list)].filter((glow) => glow > 0).map((glow) => `${key} glows ${glow}`))
    }
    const letters = { frame, along: [1, 5], height: [3, 4], out: 0.24, kind: "cafe", tone: "letterCream", lit: "neonAmber" } as const
    expect(glowing({ signs: [letters] })).toEqual([`${toneKey("letterCream")} glows ${signGlow("neonAmber")}`])
    expect(glowing({ blocks: [{ ...board, tone: "signPink", lit: "neonCream" }] })).toEqual([
      `${toneKey("signPink")} glows ${signGlow("neonCream")}`
    ])
    expect(glowing({ blocks: [{ ...board, tone: "neonPink" }] })).toEqual([`${toneKey("neonPink")} glows ${neonGlow("neonPink")}`])
    expect(glowing({ blocks: [{ ...board, tone: "signPink" }] })).toEqual([])
    expect(glowing({ signs: [{ ...letters, lit: undefined }] })).toEqual([])
  })

  it("lights a lamp's head in its own colour all night, and not its post", () => {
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

  it("lights a skylight's glass a window at a time, as it lights the windows of a wall", () => {
    const skylights = { ...plan, walls: [], roofs: [], blocks: [], signs: [], paint: [] }
    // All twelve in one 100 m cell of the ground, so their corners come back in the order they were drawn.
    skylights.props = Array.from({ length: 12 }, (_, index) => ({
      model: "skylight",
      x: index * 3 + 10,
      y: 9,
      z: 30,
      front: { x: 0, z: 1 },
      scale: 1
    }))
    const glows = glowsByColor(buildMapMesh(AREA, skylights, SIGN_WORDS, WASHINGTON_SQUARE_ARCH))
    const glass = glows.get(toneKey("glass")) ?? []
    // A box is drawn without its underside, in 10 triangles: each skylight's pane has 30 corners, all with the one glow.
    expect(glass).toHaveLength(12 * 30)
    expect(glass.every((glow) => glow > 0 && glow <= WINDOW_GLOWS)).toBe(true)
    expect(new Set(glass).size).toBeGreaterThan(6)
    for (let pane = 0; pane < 12; pane++) expect(new Set(glass.slice(pane * 30, pane * 30 + 30)).size).toBe(1)
    expect((glows.get(toneKey("trimDark")) ?? []).every((glow) => glow === 0)).toBe(true)
  })

  it("carries the plan's lights, packed for the GPU: the lamps on the street, the cafe's window and the lamps over the doors", () => {
    expect(plan.lights.length).toBeGreaterThan(10)
    expect(mesh.lights).toEqual(packLights(plan.lights))
    expect(mesh.lights).toHaveLength(plan.lights.length * LIGHT_FLOATS)
    expect(buildMapMesh(AREA, { ...plan, lights: [] }, SIGN_WORDS, WASHINGTON_SQUARE_ARCH).lights).toHaveLength(0)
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

describe("buildMapMesh, over each place's map", () => {
  // The renderer works out how deep a pixel lies from its face's normal: one that leaned would bend the outlines.
  it.each(PLACE_NAMES)("gives every triangle of %s a unit normal, square to its sides within a millimetre", (name) => {
    const place = PLACES[name]
    const area = parseMapArea(JSON.parse(readFileSync(`data/${name}.geojson`, "utf8")))
    const mesh = buildMapMesh(area, planCity(area, place.origin, place.region), SIGN_WORDS, place.origin)
    let offLength = 0
    let offPlaneMeters = 0
    for (const { positions, normals } of mesh.chunks) {
      for (let index = 0; index < positions.length; index += 9) {
        const normal = [normals[index] ?? 0, normals[index + 1] ?? 0, normals[index + 2] ?? 0] as const
        offLength = Math.max(offLength, Math.abs(Math.hypot(...normal) - 1))
        for (const corner of [index + 3, index + 6]) {
          const along = normal.reduce(
            (sum, part, axis) => sum + part * ((positions[corner + axis] ?? 0) - (positions[index + axis] ?? 0)),
            0
          )
          offPlaneMeters = Math.max(offPlaneMeters, Math.abs(along))
        }
      }
    }
    expect(offLength).toBeLessThan(1e-6)
    expect(offPlaneMeters).toBeLessThan(0.001)
  })
})

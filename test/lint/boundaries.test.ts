import path from "node:path"
import { ESLint } from "eslint"
import { describe, expect, it, vi } from "vitest"

// Loading ESLint can outlast the default limit on a busy machine.
vi.setConfig({ testTimeout: 60_000 })

const ROOT = path.resolve(import.meta.dirname, "../..")

// A snippet at a path that does not exist has no type information, so these runs leave the two typed rules out.
const ESLINT = new ESLint({
  cwd: ROOT,
  overrideConfig: {
    languageOptions: { parserOptions: { projectService: false } },
    rules: { "@typescript-eslint/no-floating-promises": "off", "@typescript-eslint/no-misused-promises": "off" }
  }
})

interface Finding {
  rule: string | null
  message: string
}

async function lint(file: string, code: string): Promise<Finding[]> {
  const results = await ESLINT.lintText(`${code}\n`, { filePath: path.join(ROOT, file) })
  return results.flatMap((result) => result.messages.map(({ ruleId, message }) => ({ rule: ruleId, message })))
}

async function rulesBroken(file: string, code: string): Promise<(string | null)[]> {
  return (await lint(file, code)).map((finding) => finding.rule)
}

describe("layers", () => {
  it.each([
    ["src/geo/probe.ts", "../platform/clock"],
    ["src/map/probe.ts", "../geo/projection"],
    ["src/meshing/probe.ts", "../art/palette"],
    ["src/meshing/probe.ts", "../map/schema"],
    ["src/meshing/probe.ts", "../decor/plan"],
    ["src/decor/probe.ts", "../art/models"],
    ["src/decor/probe.ts", "../map/schema"],
    ["src/life/probe.ts", "../decor/plan"],
    ["src/life/probe.ts", "../art/people"],
    ["src/life/probe.ts", "../platform/random"],
    ["src/render/probe.ts", "../life/town"],
    ["src/render/probe.ts", "three"],
    ["src/render/probe.ts", "../meshing/mapMesh"],
    ["src/render/probe.ts", "../art/palette"],
    ["src/render/probe.ts", "../map/schema"],
    ["src/ui/probe.ts", "../art/palette"],
    ["src/ui/probe.ts", "./strings"]
  ])("%s may import %s", async (file, specifier) => {
    expect(await lint(file, `import "${specifier}"`)).toEqual([])
  })

  it.each([
    ["src/platform/probe.ts", "../geo/projection"],
    ["src/art/probe.ts", "../platform/clock"],
    ["src/geo/probe.ts", "../map/schema"],
    ["src/geo/probe.ts", "../render/cameraRig"],
    ["src/geo/probe.ts", "three"],
    ["src/geo/probe.ts", "three/addons/utils/BufferGeometryUtils.js"],
    ["src/map/probe.ts", "../ui/strings"],
    ["src/map/deeper/probe.ts", "../../render/cameraRig"],
    ["src/meshing/probe.ts", "three"],
    ["src/decor/probe.ts", "three"],
    ["src/decor/probe.ts", "../meshing/mapMesh"],
    ["src/decor/probe.ts", "../ui/strings"],
    ["src/decor/probe.ts", "../life/town"],
    ["src/life/probe.ts", "three"],
    ["src/life/probe.ts", "../meshing/mapMesh"],
    ["src/life/probe.ts", "../render/cameraRig"],
    ["src/life/probe.ts", "../ui/strings"],
    ["src/meshing/probe.ts", "../render/cameraRig"],
    ["src/render/probe.ts", "../ui/strings"],
    ["src/render/probe.ts", "../mapWorker"],
    ["src/ui/probe.ts", "three"],
    ["src/ui/probe.ts", "../render/cameraRig"],
    ["src/ui/probe.ts", "../main"]
  ])("%s may not import %s", async (file, specifier) => {
    expect(await rulesBroken(file, `import "${specifier}"`)).toEqual(["no-restricted-imports"])
  })
})

describe("seams", () => {
  it.each([
    ["export const x = Math.random()", "no-restricted-properties"],
    ["export const x = Date.now()", "no-restricted-properties"],
    ["export const x = performance.now()", "no-restricted-globals"],
    ["requestAnimationFrame(() => undefined)", "no-restricted-globals"],
    ["setTimeout(() => undefined, 1)", "no-restricted-globals"],
    ["window.setTimeout(() => undefined, 1)", "no-restricted-syntax"],
    ["export const x = fetch('/data.json')", "no-restricted-globals"],
    ["export const x = new Date()", "no-restricted-syntax"],
    ['import { Clock } from "three"\nexport const clock = new Clock()', "no-restricted-syntax"],
    ['import * as THREE from "three"\nexport const clock = new THREE.Clock()', "no-restricted-syntax"]
  ])("outside platform/, `%s` is refused", async (code, rule) => {
    expect(await rulesBroken("src/render/probe.ts", code)).toEqual([rule])
  })

  it("a date built from a given time is no clock reading", async () => {
    expect(await lint("src/render/probe.ts", "export const x = new Date(0)")).toEqual([])
  })

  it("platform/ may read the clock and draw random numbers", async () => {
    expect(await lint("src/platform/probe.ts", "export const x = performance.now() + Math.random()")).toEqual([])
  })

  it("a unit test may not read the clock either", async () => {
    expect(await rulesBroken("test/probe.test.ts", "export const x = Math.random()")).toEqual(["no-restricted-properties"])
  })
})

describe("the page", () => {
  it("world code may not touch it", async () => {
    expect(await rulesBroken("src/geo/probe.ts", "export const x = document.title")).toEqual(["no-restricted-globals"])
    expect(await rulesBroken("src/meshing/probe.ts", "export const x = self.postMessage")).toEqual(["no-restricted-globals"])
    expect(await rulesBroken("src/map/probe.ts", "export const x = window.innerWidth")).toEqual(["no-restricted-globals"])
    expect(await rulesBroken("src/life/probe.ts", "export const x = document.title")).toEqual(["no-restricted-globals"])
  })

  it("the interface may", async () => {
    expect(await lint("src/ui/probe.ts", "export const x = document.title")).toEqual([])
  })
})

describe("structure", () => {
  it("a new folder needs a row in LAYERS first", async () => {
    expect(await lint("src/friends/probe.ts", "export const x = 1")).toEqual([
      { rule: "no-restricted-syntax", message: expect.stringContaining("needs a row in LAYERS") }
    ])
  })

  it("only the entry files sit directly in src/, and they may import any folder", async () => {
    expect(await rulesBroken("src/helpers.ts", "export const x = 1")).toEqual(["no-restricted-syntax"])
    expect(await lint("src/main.ts", 'import "./render/cameraRig"')).toEqual([])
    expect(await lint("src/mapWorker.ts", 'import "./meshing/mapMesh"')).toEqual([])
  })

  it.each(["export default 1", "export enum Zoom { Street }"])("`%s` is refused", async (code) => {
    expect(await rulesBroken("src/render/probe.ts", code)).toEqual(["no-restricted-syntax"])
  })
})

describe("the data scripts", () => {
  it("may take the world code of src/ and reach the network", async () => {
    expect(await lint("scripts/probe.ts", 'import "../src/map/schema.ts"\nexport const x = fetch("https://example.org")')).toEqual([])
  })

  it.each(["../src/render/pixelRenderer.ts", "../src/ui/strings.ts", "../src/main.ts"])("may not import %s", async (specifier) => {
    expect(await rulesBroken("scripts/probe.ts", `import "${specifier}"`)).toEqual(["no-restricted-imports"])
  })
})

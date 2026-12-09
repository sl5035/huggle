import * as THREE from "three"
import { FIGURES, readLook, type FigureKind, type FigureModel, type PersonLook, type Slot } from "../art/figures"
import { PALETTE } from "../art/palette"
import { NIGHT_LIGHTS, TONES, type ToneName } from "../art/tones"
import type { Figure } from "../life/figure"
import { LAMP_GLOW, type LinearColor, linearColor, windowGlow } from "../meshing/color"

/** Every box of every figure in a frame: a full crowd at the farthest zoom draws about two thirds of this. */
const MOST_BOXES = 32_000

const AXES = { x: 0, y: 1, z: 2 } as const

/** A figure's box made ready for the frame loop: its middle and size, and its swing as plain numbers. */
interface PreparedBox {
  middle: readonly [number, number, number]
  size: readonly [number, number, number]
  tone: ToneName | Slot
  /** The axis it swings about, or -1 if it holds still. */
  axis: number
  pivot: readonly [number, number, number]
  angle: number
  amount: number
  offset: number
}

function prepare(model: FigureModel): PreparedBox[] {
  return model.map(({ from, to, tone, swing }) => ({
    middle: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    size: [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
    tone,
    axis: swing === undefined ? -1 : AXES[swing.axis],
    pivot: swing?.pivot ?? [0, 0, 0],
    angle: swing?.angle ?? 0,
    amount: swing?.amount ?? 0,
    offset: swing?.offset ?? 0
  }))
}

export interface LifeLayer {
  readonly mesh: THREE.InstancedMesh
  /** Writes the frame's figures into the mesh as boxes, each placed, swung and coloured. */
  draw(figures: readonly Figure[], count: number): void
  dispose(): void
}

/** The life of the streets, drawn as one instanced box: every part of every figure is a copy of it. */
export function createLifeLayer(material: THREE.Material): LifeLayer {
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  // White, so each copy's own colour comes through the shader's vertex colour unchanged.
  geometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(new Float32Array((geometry.attributes["position"]?.count ?? 0) * 3).fill(1), 3)
  )
  const mesh = new THREE.InstancedMesh(geometry, material, MOST_BOXES)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOST_BOXES * 3), 3)
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  // How each copy lights up after dark, as the map's vertices say it, scaled from a byte to 0 to 1.
  const glows = new THREE.InstancedBufferAttribute(new Float32Array(MOST_BOXES), 1)
  glows.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute("instanceGlow", glows)
  // The figures move every frame and spread over the whole view; the GPU clips what lies outside it.
  mesh.frustumCulled = false
  mesh.count = 0

  const prepared = Object.fromEntries(Object.entries(FIGURES).map(([kind, models]) => [kind, models.map(prepare)])) as unknown as Readonly<
    Record<FigureKind, readonly PreparedBox[][]>
  >
  const colors = new Map<ToneName, LinearColor>()
  for (const name of Object.keys(TONES) as ToneName[]) {
    const tone: { base: keyof typeof PALETTE; toward?: keyof typeof PALETTE; amount?: number } = TONES[name]
    colors.set(name, linearColor(PALETTE[tone.base], tone.toward === undefined ? undefined : PALETTE[tone.toward], tone.amount ?? 0))
  }
  const glowOf = new Map<ToneName, number>()
  for (const [name, light] of Object.entries(NIGHT_LIGHTS) as [ToneName, "lamp" | "window"][]) {
    glowOf.set(name, (light === "lamp" ? LAMP_GLOW : windowGlow(0)) / 255)
  }
  const look: PersonLook = { style: 0, skin: "skinLight", hair: "hairDark", shirt: "trim", pants: "trimDark" }
  const matrices = mesh.instanceMatrix.array as Float32Array
  const tints = mesh.instanceColor.array as Float32Array
  const boxGlows = glows.array as Float32Array

  const toneOf = (tone: ToneName | Slot, figure: Figure): ToneName => {
    switch (tone) {
      case "skin":
      case "hair":
      case "shirt":
      case "pants":
        return look[tone]
      case "tint":
        return figure.tint
      default:
        return tone
    }
  }

  /** Writes one box's matrix: its size, then its swing about its pivot, then the figure's turn, scale and place. */
  const writeBox = (index: number, box: PreparedBox, figure: Figure, cos: number, sin: number): void => {
    const [sizeX, sizeY, sizeZ] = box.size
    // The box's three axes, scaled by its size, and its middle, in the figure's own space.
    let ax = sizeX
    let ay = 0
    let az = 0
    let bx = 0
    let by = sizeY
    let bz = 0
    let cx = 0
    let cy = 0
    let cz = sizeZ
    let mx = box.middle[0]
    let my = box.middle[1]
    let mz = box.middle[2]
    if (box.axis >= 0) {
      const angle = box.angle + box.amount * Math.sin(figure.phase + box.offset)
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const [px, py, pz] = box.pivot
      const rx = mx - px
      const ry = my - py
      const rz = mz - pz
      if (box.axis === 0) {
        by = c * sizeY
        bz = s * sizeY
        cy = -s * sizeZ
        cz = c * sizeZ
        my = py + c * ry - s * rz
        mz = pz + s * ry + c * rz
      } else if (box.axis === 1) {
        ax = c * sizeX
        az = -s * sizeX
        cx = s * sizeZ
        cz = c * sizeZ
        mx = px + c * rx + s * rz
        mz = pz - s * rx + c * rz
      } else {
        ax = c * sizeX
        ay = s * sizeX
        bx = -s * sizeY
        by = c * sizeY
        mx = px + c * rx - s * ry
        my = py + s * rx + c * ry
      }
    }
    const k = figure.scale
    const offset = index * 16
    // Turned about y by the figure's heading, so the model's +z points along (sin, cos), then scaled and placed.
    matrices[offset] = k * (ax * cos + az * sin)
    matrices[offset + 1] = k * ay
    matrices[offset + 2] = k * (az * cos - ax * sin)
    matrices[offset + 3] = 0
    matrices[offset + 4] = k * (bx * cos + bz * sin)
    matrices[offset + 5] = k * by
    matrices[offset + 6] = k * (bz * cos - bx * sin)
    matrices[offset + 7] = 0
    matrices[offset + 8] = k * (cx * cos + cz * sin)
    matrices[offset + 9] = k * cy
    matrices[offset + 10] = k * (cz * cos - cx * sin)
    matrices[offset + 11] = 0
    matrices[offset + 12] = figure.x + k * (mx * cos + mz * sin)
    matrices[offset + 13] = figure.y + k * my
    matrices[offset + 14] = figure.z + k * (mz * cos - mx * sin)
    matrices[offset + 15] = 1
  }

  return {
    mesh,
    draw(figures, count) {
      let boxes = 0
      for (let index = 0; index < count; index++) {
        const figure = figures[index]
        if (figure === undefined) break
        const model = prepared[figure.kind][figure.variant] ?? prepared[figure.kind][0]
        if (model === undefined || boxes + model.length > MOST_BOXES) break
        if (figure.kind === "walker" || figure.kind === "sitter") readLook(figure.look, look)
        const cos = Math.cos(figure.heading)
        const sin = Math.sin(figure.heading)
        for (const box of model) {
          writeBox(boxes, box, figure, cos, sin)
          const tone = toneOf(box.tone, figure)
          const color = colors.get(tone)
          tints[boxes * 3] = color?.[0] ?? 1
          tints[boxes * 3 + 1] = color?.[1] ?? 1
          tints[boxes * 3 + 2] = color?.[2] ?? 1
          boxGlows[boxes] = glowOf.get(tone) ?? 0
          boxes++
        }
      }
      mesh.count = boxes
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, boxes * 16)
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor?.clearUpdateRanges()
      mesh.instanceColor?.addUpdateRange(0, boxes * 3)
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
      glows.clearUpdateRanges()
      glows.addUpdateRange(0, boxes)
      glows.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      mesh.dispose()
    }
  }
}

import type { LinearColor } from "./color"

export type Vec3 = readonly [number, number, number]

/** Flat-shaded triangles, three vertices each, ready to hand to the GPU. */
export interface MeshArrays {
  positions: Float32Array
  normals: Float32Array
  colors: Float32Array
}

export interface TriangleBuilder {
  /** Adds a triangle facing normal; the corners are reordered if they wind the other way. */
  add(a: Vec3, b: Vec3, c: Vec3, normal: Vec3, color: LinearColor): void
  finish(): MeshArrays
}

export function createTriangleBuilder(): TriangleBuilder {
  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  return {
    add(a, b, c, normal, color) {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const facing =
        ((ab[1] ?? 0) * (ac[2] ?? 0) - (ab[2] ?? 0) * (ac[1] ?? 0)) * normal[0] +
        ((ab[2] ?? 0) * (ac[0] ?? 0) - (ab[0] ?? 0) * (ac[2] ?? 0)) * normal[1] +
        ((ab[0] ?? 0) * (ac[1] ?? 0) - (ab[1] ?? 0) * (ac[0] ?? 0)) * normal[2]
      if (facing === 0) return
      const corners = facing > 0 ? [a, b, c] : [a, c, b]
      for (const corner of corners) {
        positions.push(...corner)
        normals.push(...normal)
        colors.push(...color)
      }
    },
    finish() {
      return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors) }
    }
  }
}

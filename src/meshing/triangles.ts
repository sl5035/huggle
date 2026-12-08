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
}

/** A float array that doubles as it fills, so a large map is built without millions of boxed numbers. */
function createGrowingArray(): { push(x: number, y: number, z: number): void; finish(): Float32Array } {
  let data = new Float32Array(3 * 1024)
  let length = 0
  return {
    push(x, y, z) {
      if (length + 3 > data.length) {
        const grown = new Float32Array(data.length * 2)
        grown.set(data)
        data = grown
      }
      data[length] = x
      data[length + 1] = y
      data[length + 2] = z
      length += 3
    },
    finish: () => data.slice(0, length)
  }
}

function createArrays(): { add: TriangleBuilder["add"]; finish(): MeshArrays; isEmpty(): boolean } {
  const positions = createGrowingArray()
  const normals = createGrowingArray()
  const colors = createGrowingArray()
  let count = 0
  return {
    add(a, b, c, normal, color) {
      const abX = b[0] - a[0]
      const abY = b[1] - a[1]
      const abZ = b[2] - a[2]
      const acX = c[0] - a[0]
      const acY = c[1] - a[1]
      const acZ = c[2] - a[2]
      const facing = (abY * acZ - abZ * acY) * normal[0] + (abZ * acX - abX * acZ) * normal[1] + (abX * acY - abY * acX) * normal[2]
      if (facing === 0) return
      for (const corner of facing > 0 ? [a, b, c] : [a, c, b]) {
        positions.push(corner[0], corner[1], corner[2])
        normals.push(normal[0], normal[1], normal[2])
        colors.push(color[0], color[1], color[2])
      }
      count++
    },
    finish: () => ({ positions: positions.finish(), normals: normals.finish(), colors: colors.finish() }),
    isEmpty: () => count === 0
  }
}

export function createTriangleBuilder(): TriangleBuilder & { finish(): MeshArrays } {
  return createArrays()
}

/**
 * Sorts triangles into square cells of the ground by their first corner, one set of arrays per cell, so the
 * renderer can skip the cells the camera cannot see.
 */
export function createChunkedBuilder(cellMeters: number): TriangleBuilder & { finish(): MeshArrays[] } {
  const chunks = new Map<string, ReturnType<typeof createArrays>>()
  return {
    add(a, b, c, normal, color) {
      const key = `${Math.floor(a[0] / cellMeters)},${Math.floor(a[2] / cellMeters)}`
      let chunk = chunks.get(key)
      if (chunk === undefined) {
        chunk = createArrays()
        chunks.set(key, chunk)
      }
      chunk.add(a, b, c, normal, color)
    },
    finish: () => [...chunks.values()].filter((chunk) => !chunk.isEmpty()).map((chunk) => chunk.finish())
  }
}

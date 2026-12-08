/** A rectangle of ground, in metres: the part of the map the life of the streets runs in. */
export interface Region {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export function createRegion(): Region {
  return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }
}

export function inRegion(region: Region, x: number, z: number): boolean {
  return x >= region.minX && x <= region.maxX && z >= region.minZ && z <= region.maxZ
}

/** A region grown by a margin on every side, written into another. */
export function growRegion(region: Region, marginMeters: number, into: Region): Region {
  into.minX = region.minX - marginMeters
  into.maxX = region.maxX + marginMeters
  into.minZ = region.minZ - marginMeters
  into.maxZ = region.maxZ + marginMeters
  return into
}

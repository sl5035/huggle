/** A spot on the ground in metres from the origin. x grows east and z grows south, as in a three.js scene with y up. */
export interface GroundPoint {
  x: number
  z: number
}

export interface LonLat {
  lon: number
  lat: number
}

export interface Projection {
  toGround(point: LonLat): GroundPoint
  toLonLat(point: GroundPoint): LonLat
}

/** The middle of Washington Square Arch: every scene coordinate is measured from here. */
export const WASHINGTON_SQUARE_ARCH: LonLat = { lon: -73.99712, lat: 40.73116 }

const EARTH_RADIUS_METERS = 6_371_008.8
const RADIANS_PER_DEGREE = Math.PI / 180

/** A flat projection around origin. Within 5 km of it, distances are off by less than 0.1%. */
export function createProjection(origin: LonLat): Projection {
  const metersPerDegreeLat = EARTH_RADIUS_METERS * RADIANS_PER_DEGREE
  const metersPerDegreeLon = metersPerDegreeLat * Math.cos(origin.lat * RADIANS_PER_DEGREE)
  return {
    toGround: ({ lon, lat }) => ({ x: (lon - origin.lon) * metersPerDegreeLon, z: (origin.lat - lat) * metersPerDegreeLat }),
    toLonLat: ({ x, z }) => ({ lon: origin.lon + x / metersPerDegreeLon, lat: origin.lat - z / metersPerDegreeLat })
  }
}

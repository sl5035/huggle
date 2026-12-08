import type { GroundPoint } from "../geo/projection"

/** A line made ready to be sampled every frame without allocating: its points, and the distance along it to each. */
export interface Track {
  xs: Float64Array
  zs: Float64Array
  distances: Float64Array
  length: number
}

/** A point on a track and the track's direction there, written into an object the caller reuses. */
export interface TrackSample {
  x: number
  z: number
  alongX: number
  alongZ: number
}

export function createSample(): TrackSample {
  return { x: 0, z: 0, alongX: 1, alongZ: 0 }
}

export function toTrack(line: readonly GroundPoint[]): Track {
  const points = line.filter((point, index) => {
    const before = line[index - 1]
    return before === undefined || Math.hypot(point.x - before.x, point.z - before.z) > 1e-6
  })
  const xs = Float64Array.from(points, ({ x }) => x)
  const zs = Float64Array.from(points, ({ z }) => z)
  const distances = new Float64Array(points.length)
  for (let index = 1; index < points.length; index++) {
    distances[index] =
      (distances[index - 1] ?? 0) + Math.hypot((xs[index] ?? 0) - (xs[index - 1] ?? 0), (zs[index] ?? 0) - (zs[index - 1] ?? 0))
  }
  return { xs, zs, distances, length: distances[points.length - 1] ?? 0 }
}

/** The point at a distance along a track, held to its ends, measured from its end instead when backward. */
export function sampleTrack(track: Track, distance: number, backward: boolean, into: TrackSample): TrackSample {
  const { xs, zs, distances, length } = track
  const along = Math.min(length, Math.max(0, backward ? length - distance : distance))
  let piece = 0
  while (piece < distances.length - 2 && (distances[piece + 1] ?? 0) < along) piece++
  const fromX = xs[piece] ?? 0
  const fromZ = zs[piece] ?? 0
  const pieceLength = (distances[piece + 1] ?? 0) - (distances[piece] ?? 0)
  if (pieceLength <= 0) {
    into.x = fromX
    into.z = fromZ
    return into
  }
  const directionX = ((xs[piece + 1] ?? 0) - fromX) / pieceLength
  const directionZ = ((zs[piece + 1] ?? 0) - fromZ) / pieceLength
  const past = along - (distances[piece] ?? 0)
  into.x = fromX + directionX * past
  into.z = fromZ + directionZ * past
  into.alongX = backward ? -directionX : directionX
  into.alongZ = backward ? -directionZ : directionZ
  return into
}

/** The heading of a figure facing along a direction on the ground: its model's front, +z, turned to point that way. */
export function headingOf(alongX: number, alongZ: number): number {
  return Math.atan2(alongX, alongZ)
}

/** The nearest point of a track to a point: the distance along the track to it, and how far away it is. */
export interface TrackNearest {
  distance: number
  gap: number
}

export function nearestOnTrack(track: Track, x: number, z: number): TrackNearest {
  const { xs, zs, distances } = track
  let best: TrackNearest = { distance: 0, gap: Number.POSITIVE_INFINITY }
  for (let piece = 0; piece < distances.length - 1; piece++) {
    const fromX = xs[piece] ?? 0
    const fromZ = zs[piece] ?? 0
    const length = (distances[piece + 1] ?? 0) - (distances[piece] ?? 0)
    if (length <= 0) continue
    const directionX = ((xs[piece + 1] ?? 0) - fromX) / length
    const directionZ = ((zs[piece + 1] ?? 0) - fromZ) / length
    const along = Math.min(length, Math.max(0, (x - fromX) * directionX + (z - fromZ) * directionZ))
    const gap = Math.hypot(fromX + directionX * along - x, fromZ + directionZ * along - z)
    if (gap < best.gap) best = { distance: (distances[piece] ?? 0) + along, gap }
  }
  return best
}

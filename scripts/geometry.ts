/** Longitude, then latitude. */
export type Position = [number, number]

/** West, south, east, north. */
export type Bbox = [number, number, number, number]

export function isInside([lon, lat]: Position, [west, south, east, north]: Bbox): boolean {
  return lon >= west && lon <= east && lat >= south && lat <= north
}

/** The centre of a closed ring by area, or the mean of its points when it has no area. */
export function ringCentroid(ring: readonly Position[]): Position {
  // Measured from the first point: products of whole coordinates, such as 139.67 × 35.66, swamp a building's area.
  const [originLon, originLat] = ring[0] ?? [0, 0]
  let twiceArea = 0
  let lon = 0
  let lat = 0
  for (let index = 0; index < ring.length - 1; index++) {
    const [lon0, lat0] = ring[index] as Position
    const [lon1, lat1] = ring[index + 1] as Position
    const [x0, y0, x1, y1] = [lon0 - originLon, lat0 - originLat, lon1 - originLon, lat1 - originLat]
    const cross = x0 * y1 - x1 * y0
    twiceArea += cross
    lon += (x0 + x1) * cross
    lat += (y0 + y1) * cross
  }
  if (twiceArea === 0) {
    const points = ring.slice(0, -1)
    return [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, y]) => sum + y, 0) / points.length]
  }
  return [originLon + lon / (3 * twiceArea), originLat + lat / (3 * twiceArea)]
}

/** Whether point lies inside a closed ring, by counting crossings of a ray to the east. */
export function pointInRing([lon, lat]: Position, ring: readonly Position[]): boolean {
  let inside = false
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [x0, y0] = ring[index] as Position
    const [x1, y1] = ring[previous] as Position
    if (y0 > lat !== y1 > lat && lon < ((x1 - x0) * (lat - y0)) / (y1 - y0) + x0) {
      inside = !inside
    }
  }
  return inside
}

/** One segment cut to bbox (Liang–Barsky), with how far along it the cut starts and ends. */
function clipSegment(a: Position, b: Position, [west, south, east, north]: Bbox): { from: number; to: number } | null {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  let from = 0
  let to = 1
  for (const [p, q] of [
    [-dx, a[0] - west],
    [dx, east - a[0]],
    [-dy, a[1] - south],
    [dy, north - a[1]]
  ] as const) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const ratio = q / p
    if (p < 0) {
      if (ratio > to) return null
      from = Math.max(from, ratio)
    } else {
      if (ratio < from) return null
      to = Math.min(to, ratio)
    }
  }
  return { from, to }
}

function along(a: Position, b: Position, fraction: number): Position {
  return fraction === 0 ? a : fraction === 1 ? b : [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction]
}

/** The parts of a line inside bbox, split where the line leaves it and comes back. */
export function clipLine(line: readonly Position[], bbox: Bbox): Position[][] {
  const pieces: Position[][] = []
  let piece: Position[] = []
  for (let index = 0; index < line.length - 1; index++) {
    const a = line[index] as Position
    const b = line[index + 1] as Position
    const cut = clipSegment(a, b, bbox)
    if (cut === null) {
      if (piece.length > 1) pieces.push(piece)
      piece = []
      continue
    }
    if (cut.from > 0 || piece.length === 0) {
      if (piece.length > 1) pieces.push(piece)
      piece = [along(a, b, cut.from)]
    }
    piece.push(along(a, b, cut.to))
    if (cut.to < 1) {
      pieces.push(piece)
      piece = []
    }
  }
  if (piece.length > 1) pieces.push(piece)
  return pieces
}

/** A closed ring cut to bbox (Sutherland–Hodgman), or null when too little of it is inside. */
export function clipRing(ring: readonly Position[], [west, south, east, north]: Bbox): Position[] | null {
  const edges: { inside: (point: Position) => boolean; cross: (a: Position, b: Position) => Position }[] = [
    { inside: ([x]) => x >= west, cross: (a, b) => along(a, b, (west - a[0]) / (b[0] - a[0])) },
    { inside: ([x]) => x <= east, cross: (a, b) => along(a, b, (east - a[0]) / (b[0] - a[0])) },
    { inside: ([, y]) => y >= south, cross: (a, b) => along(a, b, (south - a[1]) / (b[1] - a[1])) },
    { inside: ([, y]) => y <= north, cross: (a, b) => along(a, b, (north - a[1]) / (b[1] - a[1])) }
  ]
  let points = ring.slice(0, -1)
  for (const edge of edges) {
    const kept: Position[] = []
    for (let index = 0; index < points.length; index++) {
      const current = points[index] as Position
      const previous = points[(index + points.length - 1) % points.length] as Position
      if (edge.inside(current)) {
        if (!edge.inside(previous)) kept.push(edge.cross(previous, current))
        kept.push(current)
      } else if (edge.inside(previous)) {
        kept.push(edge.cross(previous, current))
      }
    }
    points = kept
  }
  const first = points[0]
  return points.length >= 3 && first !== undefined ? [...points, first] : null
}

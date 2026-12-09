import type { GroundPoint } from "../geo/projection"

/** Which way traffic runs along a street's line: both ways, only from its first point toward its last, or only back. */
export type Oneway = "both" | "forward" | "backward"

/** The side of the road traffic keeps to. */
export type DrivingSide = "right" | "left"

/** A drivable street: its centre line, half its drawn width, and the traffic it carries. */
export interface StreetLine {
  line: GroundPoint[]
  halfWidth: number
  oneway: Oneway
  busRoute: boolean
}

/** Zebra stripes run along the street, a step past the edge of the street they cross. */
export const CROSSWALK = { gap: 1, depth: 3.5, stripe: 0.7, spacing: 1.3, edge: 0.6 } as const
/** People walk this far beyond the curb. */
const SIDEWALK_METERS = 1.8
/** A park path that ends this near a sidewalk joins it. */
const PATH_JOIN_METERS = 10
/** Cars stop this far before a crosswalk. */
const STOP_METERS = 0.6
/** Arms closer than this to the first arm's line take turns with it at the lights; the rest go when it stops. */
const SAME_AXIS_COSINE = Math.cos((40 * Math.PI) / 180)

export const keyOf = ({ x, z }: GroundPoint): string => `${x.toFixed(2)},${z.toFixed(2)}`
/** The unit vector to the right of a direction of travel. */
export const rightOf = (along: GroundPoint): GroundPoint => ({ x: -along.z, z: along.x })

export function lengthOf(line: readonly GroundPoint[]): number {
  let length = 0
  for (let index = 0; index < line.length - 1; index++) {
    const a = line[index] as GroundPoint
    const b = line[index + 1] as GroundPoint
    length += Math.hypot(b.x - a.x, b.z - a.z)
  }
  return length
}

/** The straight pieces of a line between two distances along it, each with its direction. */
export function piecesBetween(
  line: readonly GroundPoint[],
  start: number,
  end: number
): { from: GroundPoint; to: GroundPoint; along: GroundPoint }[] {
  const pieces: { from: GroundPoint; to: GroundPoint; along: GroundPoint }[] = []
  let walked = 0
  for (let index = 0; index < line.length - 1 && walked < end; index++) {
    const a = line[index] as GroundPoint
    const b = line[index + 1] as GroundPoint
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length === 0) continue
    const along = { x: (b.x - a.x) / length, z: (b.z - a.z) / length }
    const low = Math.max(start, walked) - walked
    const high = Math.min(end, walked + length) - walked
    if (high > low) {
      pieces.push({
        from: { x: a.x + along.x * low, z: a.z + along.z * low },
        to: { x: a.x + along.x * high, z: a.z + along.z * high },
        along
      })
    }
    walked += length
  }
  return pieces
}

/** The point at a distance along a line and the line's direction there, held to the line's ends. */
export function pointAt(line: readonly GroundPoint[], distance: number): { point: GroundPoint; along: GroundPoint } {
  const [piece] = piecesBetween(line, Math.max(distance, 0), Number.POSITIVE_INFINITY)
  if (piece !== undefined) return { point: piece.from, along: piece.along }
  const last = piecesBetween(line, 0, Number.POSITIVE_INFINITY).at(-1)
  return last === undefined ? { point: line[0] ?? { x: 0, z: 0 }, along: { x: 1, z: 0 } } : { point: last.to, along: last.along }
}

/** The point of a line nearest another point: how far along the line it lies, and how far away. */
function nearestOnLine(line: readonly GroundPoint[], point: GroundPoint): { distance: number; gap: number; foot: GroundPoint } {
  let best = { distance: 0, gap: Number.POSITIVE_INFINITY, foot: line[0] ?? point }
  let walked = 0
  for (let index = 0; index < line.length - 1; index++) {
    const a = line[index] as GroundPoint
    const b = line[index + 1] as GroundPoint
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length === 0) continue
    const along = Math.min(length, Math.max(0, ((point.x - a.x) * (b.x - a.x) + (point.z - a.z) * (b.z - a.z)) / length))
    const foot = { x: a.x + ((b.x - a.x) * along) / length, z: a.z + ((b.z - a.z) * along) / length }
    const gap = Math.hypot(foot.x - point.x, foot.z - point.z)
    if (gap < best.gap) best = { distance: walked + along, gap, foot }
    walked += length
  }
  return best
}

/** The part of a line between two distances along it. */
export function cutLine(line: readonly GroundPoint[], start: number, end: number): GroundPoint[] {
  const pieces = piecesBetween(line, start, end)
  const first = pieces[0]
  return first === undefined ? [pointAt(line, start).point] : [first.from, ...pieces.map(({ to }) => to)]
}

/** A line moved sideways, to the right of its direction where offset is positive, with mitred bends. */
export function offsetLine(line: readonly GroundPoint[], offset: number): GroundPoint[] {
  const points = line.filter((point, index) => index === 0 || keyOf(point) !== keyOf(line[index - 1] as GroundPoint))
  if (points.length < 2) return points.map((point) => ({ ...point }))
  const normals = points.slice(1).map((point, index) => {
    const before = points[index] as GroundPoint
    const length = Math.hypot(point.x - before.x, point.z - before.z)
    return rightOf({ x: (point.x - before.x) / length, z: (point.z - before.z) / length })
  })
  return points.map((point, index) => {
    const a = normals[Math.max(0, index - 1)] as GroundPoint
    const b = normals[Math.min(normals.length - 1, index)] as GroundPoint
    const sum = Math.hypot(a.x + b.x, a.z + b.z) || 1
    const mitre = { x: (a.x + b.x) / sum, z: (a.z + b.z) / sum }
    const scale = offset / Math.max(0.35, mitre.x * a.x + mitre.z * a.z)
    return { x: point.x + mitre.x * scale, z: point.z + mitre.z * scale }
  })
}

/** One street's line between two nodes of the network. */
export interface Segment {
  street: number
  line: GroundPoint[]
  length: number
  start: number
  end: number
}

/** One way out of a node along a segment: outward when the segment starts there. */
export interface Arm {
  segment: number
  outward: boolean
  along: GroundPoint
  /** How far out the crosswalk across this arm begins: past the widest other street that meets it. */
  reach: number
  crosswalk: boolean
}

/** Where segments meet or end. Three or more arms make a junction, with lights and crosswalks. */
export interface StreetNode {
  point: GroundPoint
  arms: Arm[]
  signalled: boolean
  /** For each arm, which of the two turns at the lights it takes. */
  groups: number[]
}

export interface StreetGraph {
  segments: Segment[]
  nodes: StreetNode[]
}

/** A segment's line walked away from the node at this arm. */
export function armPath(segments: readonly Segment[], arm: Arm): GroundPoint[] {
  const line = (segments[arm.segment] as Segment).line
  return arm.outward ? line : [...line].reverse()
}

/** The streets cut into segments at every junction, every end, and wherever one street runs on into the next. */
export function streetGraph(streets: readonly StreetLine[]): StreetGraph {
  const armCounts = new Map<string, number>()
  const ends = new Set<string>()
  for (const { line } of streets) {
    line.forEach((point, index) => {
      const key = keyOf(point)
      armCounts.set(key, (armCounts.get(key) ?? 0) + (index > 0 ? 1 : 0) + (index < line.length - 1 ? 1 : 0))
      if (index === 0 || index === line.length - 1) ends.add(key)
    })
  }
  const nodes: StreetNode[] = []
  const nodeAt = new Map<string, number>()
  const nodeOf = (point: GroundPoint): number => {
    const key = keyOf(point)
    let index = nodeAt.get(key)
    if (index === undefined) {
      index = nodes.push({ point, arms: [], signalled: false, groups: [] }) - 1
      nodeAt.set(key, index)
    }
    return index
  }

  const segments: Segment[] = []
  streets.forEach((street, streetIndex) => {
    let from = 0
    for (let index = 1; index < street.line.length; index++) {
      const key = keyOf(street.line[index] as GroundPoint)
      if (index < street.line.length - 1 && (armCounts.get(key) ?? 0) < 3 && !ends.has(key)) continue
      const line = street.line.slice(from, index + 1)
      const length = lengthOf(line)
      if (length > 0) {
        segments.push({ street: streetIndex, line, length, start: nodeOf(line[0] as GroundPoint), end: nodeOf(line.at(-1) as GroundPoint) })
      }
      from = index
    }
  })

  segments.forEach((segment, index) => {
    const start = nodes[segment.start] as StreetNode
    const end = nodes[segment.end] as StreetNode
    start.arms.push({ segment: index, outward: true, along: pointAt(segment.line, 0).along, reach: 0, crosswalk: false })
    end.arms.push({ segment: index, outward: false, along: pointAt([...segment.line].reverse(), 0).along, reach: 0, crosswalk: false })
  })
  for (const node of nodes) {
    node.arms.sort((a, b) => Math.atan2(a.along.z, a.along.x) - Math.atan2(b.along.z, b.along.x))
    node.signalled = node.arms.length >= 3
    if (!node.signalled) continue
    for (const arm of node.arms) {
      const own = (segments[arm.segment] as Segment).street
      const others = node.arms.filter((other) => (segments[other.segment] as Segment).street !== own)
      arm.reach =
        Math.max(0, ...others.map((other) => (streets[(segments[other.segment] as Segment).street] as StreetLine).halfWidth)) +
        CROSSWALK.gap
      arm.crosswalk = (segments[arm.segment] as Segment).length >= arm.reach + CROSSWALK.depth
    }
    const axis = (node.arms[0] as Arm).along
    const across = node.arms.map((arm) => Math.abs(arm.along.x * axis.x + arm.along.z * axis.z))
    node.groups = across.map((cosine) => (cosine >= SAME_AXIS_COSINE ? 0 : 1))
    if (!node.groups.includes(1)) node.groups[across.indexOf(Math.min(...across))] = 1
  }
  return { segments, nodes }
}

export type WalkwayKind = "sidewalk" | "corner" | "crossing" | "path"

/** A line people walk between two points of the walking graph; a crossing waits for the cars on its street to stop. */
export interface Walkway {
  kind: WalkwayKind
  from: number
  to: number
  line: GroundPoint[]
  length: number
  crossing?: { node: number; arm: number }
}

/** A lane cars drive one way along, from one node of the network to the next, its line offset to its side of the street. */
export interface Lane {
  line: GroundPoint[]
  length: number
  from: number
  to: number
  /** The arm of the node it ends at, whose light it stops for. */
  toArm: number
  busRoute: boolean
}

/** The path a car takes across a node, from the end of one lane to the start of another. */
export interface Turn {
  from: number
  to: number
  line: GroundPoint[]
  length: number
  straight: boolean
  /** Into the lane in the same place across its street as the lane it leaves; the others change lanes on the way. */
  keepsLane: boolean
}

/** Where a set of lights hangs over an arm of a junction, facing the cars that come along it. */
export interface SignalHead {
  point: GroundPoint
  facing: GroundPoint
  node: number
  arm: number
}

/** Everything that moves along the streets needs: where to walk, where to drive, and where the lights are. */
export interface StreetNetwork {
  /** Each node's turn at the lights by arm; empty for a node with no lights. */
  junctions: { point: GroundPoint; groups: number[] }[]
  points: GroundPoint[]
  walkways: Walkway[]
  lanes: Lane[]
  turns: Turn[]
  heads: SignalHead[]
}

function quadratic(from: GroundPoint, control: GroundPoint, to: GroundPoint, steps: number): GroundPoint[] {
  return Array.from({ length: steps + 1 }, (_, step) => {
    const t = step / steps
    const u = 1 - t
    return { x: u * u * from.x + 2 * u * t * control.x + t * t * to.x, z: u * u * from.z + 2 * u * t * control.z + t * t * to.z }
  })
}

/** Where two rays cross, as distances along each, or undefined when they run nearly parallel. */
function crossing(a: GroundPoint, alongA: GroundPoint, b: GroundPoint, alongB: GroundPoint): { t: number; u: number } | undefined {
  const det = alongA.x * -alongB.z - alongA.z * -alongB.x
  if (Math.abs(det) < 0.2) return undefined
  const dx = b.x - a.x
  const dz = b.z - a.z
  return { t: (dx * -alongB.z - dz * -alongB.x) / det, u: (alongA.x * dz - alongA.z * dx) / det }
}

/** A path between two feet of the walking graph that meets where their sidewalks would, or runs straight across. */
function cornerLine(from: GroundPoint, fromAlong: GroundPoint, to: GroundPoint, toAlong: GroundPoint): GroundPoint[] {
  const meet = crossing(from, fromAlong, to, toAlong)
  const span = Math.hypot(to.x - from.x, to.z - from.z)
  if (meet === undefined || meet.t > 0.5 || meet.u > 0.5 || Math.max(-meet.t, -meet.u) > span * 2 + 4) return [from, to]
  return [from, { x: from.x + fromAlong.x * meet.t, z: from.z + fromAlong.z * meet.t }, to]
}

/** The lanes of a street, as offsets to the right of the direction of travel, left to right. */
function laneOffsets(street: StreetLine, drivesOn: DrivingSide): number[] {
  if (street.oneway === "both") return [drivesOn === "right" ? street.halfWidth / 2 : -street.halfWidth / 2]
  const count = street.halfWidth >= 7 ? 3 : street.halfWidth >= 4.5 ? 2 : 1
  const spacing = ((street.halfWidth * 2) / count) * 0.9
  return Array.from({ length: count }, (_, lane) => (lane - (count - 1) / 2) * spacing)
}

/** The walking, driving and signal network of the streets, and the paths through the parks, with traffic on drivesOn. */
export function streetNetwork(streets: readonly StreetLine[], paths: readonly GroundPoint[][], drivesOn: DrivingSide): StreetNetwork {
  const { segments, nodes } = streetGraph(streets)
  const points: GroundPoint[] = []
  const walkways: Walkway[] = []
  const addWay = (kind: WalkwayKind, from: number, to: number, line: GroundPoint[], crossingOf?: Walkway["crossing"]): void => {
    const way: Walkway = { kind, from, to, line, length: lengthOf(line) }
    if (crossingOf !== undefined) way.crossing = crossingOf
    walkways.push(way)
  }

  // Each arm's two feet: where its sidewalks meet its crosswalk, or its end where it has none.
  const footDistance = (node: StreetNode, arm: Arm): number => {
    const length = (segments[arm.segment] as Segment).length
    if (!node.signalled) return 0
    return arm.crosswalk ? arm.reach + CROSSWALK.depth / 2 : Math.min(arm.reach + CROSSWALK.depth / 2, length / 2)
  }
  const feet = nodes.map((node) =>
    node.arms.map((arm) => {
      const street = streets[(segments[arm.segment] as Segment).street] as StreetLine
      const { point, along } = pointAt(armPath(segments, arm), footDistance(node, arm))
      const side = rightOf(along)
      const out = street.halfWidth + SIDEWALK_METERS
      const foot = (sign: number): number => points.push({ x: point.x + side.x * out * sign, z: point.z + side.z * out * sign }) - 1
      return { left: foot(-1), right: foot(1), along }
    })
  )

  nodes.forEach((node, nodeIndex) => {
    const nodeFeet = feet[nodeIndex] ?? []
    node.arms.forEach((arm, armIndex) => {
      const here = nodeFeet[armIndex]
      const next = nodeFeet[(armIndex + 1) % nodeFeet.length]
      if (here === undefined || next === undefined) return
      if (arm.crosswalk) {
        addWay("crossing", here.left, here.right, [points[here.left] as GroundPoint, points[here.right] as GroundPoint], {
          node: nodeIndex,
          arm: armIndex
        })
      }
      const from = points[here.right] as GroundPoint
      const to = points[next.left] as GroundPoint
      const line = nodeFeet.length === 1 ? [from, to] : cornerLine(from, here.along, to, next.along)
      addWay("corner", here.right, next.left, line)
    })
  })

  segments.forEach((segment, segmentIndex) => {
    const street = streets[segment.street] as StreetLine
    const start = nodes[segment.start] as StreetNode
    const end = nodes[segment.end] as StreetNode
    const startArm = start.arms.findIndex((arm) => arm.segment === segmentIndex && arm.outward)
    const endArm = end.arms.findIndex((arm) => arm.segment === segmentIndex && !arm.outward)
    const startFeet = feet[segment.start]?.[startArm]
    const endFeet = feet[segment.end]?.[endArm]
    if (startFeet === undefined || endFeet === undefined) return
    const from = footDistance(start, start.arms[startArm] as Arm)
    const to = segment.length - footDistance(end, end.arms[endArm] as Arm)
    for (const sign of [1, -1]) {
      const first = sign > 0 ? startFeet.right : startFeet.left
      const last = sign > 0 ? endFeet.left : endFeet.right
      const middle =
        to - from > 0.5 ? offsetLine(cutLine(segment.line, from, to), sign * (street.halfWidth + SIDEWALK_METERS)).slice(1, -1) : []
      addWay("sidewalk", first, last, [points[first] as GroundPoint, ...middle, points[last] as GroundPoint])
    }
  })

  // Park paths, cut wherever they meet or end.
  const pathCounts = new Map<string, number>()
  const pathEnds = new Set<string>()
  for (const line of paths) {
    line.forEach((point, index) => {
      const key = keyOf(point)
      pathCounts.set(key, (pathCounts.get(key) ?? 0) + (index > 0 ? 1 : 0) + (index < line.length - 1 ? 1 : 0))
      if (index === 0 || index === line.length - 1) pathEnds.add(key)
    })
  }
  const pathPoint = new Map<string, number>()
  const pathPointOf = (point: GroundPoint): number => {
    const key = keyOf(point)
    let index = pathPoint.get(key)
    if (index === undefined) {
      index = points.push(point) - 1
      pathPoint.set(key, index)
    }
    return index
  }
  for (const line of paths) {
    let from = 0
    for (let index = 1; index < line.length; index++) {
      const key = keyOf(line[index] as GroundPoint)
      if (index < line.length - 1 && (pathCounts.get(key) ?? 0) < 3 && !pathEnds.has(key)) continue
      const piece = line.slice(from, index + 1)
      if (lengthOf(piece) > 0) addWay("path", pathPointOf(piece[0] as GroundPoint), pathPointOf(piece.at(-1) as GroundPoint), piece)
      from = index
    }
  }

  // Where a park path ends near a sidewalk, it joins it there, so people walk in and out of the park.
  const waysEnding = new Map<number, number>()
  for (const { from, to } of walkways) for (const end of [from, to]) waysEnding.set(end, (waysEnding.get(end) ?? 0) + 1)
  for (const end of pathPoint.values()) {
    if (waysEnding.get(end) !== 1) continue
    const at = points[end] as GroundPoint
    let best: { way: number; distance: number; gap: number; foot: GroundPoint } | undefined
    walkways.forEach((way, index) => {
      if (way.kind !== "sidewalk" && way.kind !== "corner") return
      const near = nearestOnLine(way.line, at)
      if (near.gap <= PATH_JOIN_METERS && (best === undefined || near.gap < best.gap)) best = { way: index, ...near }
    })
    if (best === undefined) continue
    const way = walkways[best.way] as Walkway
    let foot = best.distance < 0.05 ? way.from : best.distance > way.length - 0.05 ? way.to : -1
    if (foot < 0) {
      foot = points.push(best.foot) - 1
      const first = [...cutLine(way.line, 0, best.distance).slice(0, -1), best.foot]
      const second = [best.foot, ...cutLine(way.line, best.distance, way.length).slice(1)]
      walkways[best.way] = { kind: way.kind, from: way.from, to: foot, line: first, length: lengthOf(first) }
      addWay(way.kind, foot, way.to, second)
    }
    addWay("path", end, foot, [at, points[foot] as GroundPoint])
  }

  // Lanes run between the stop lines, past the crosswalks; a node with no lights is driven straight through.
  const carClear = (node: StreetNode, arm: Arm): number => {
    if (!node.signalled) return 0
    const length = (segments[arm.segment] as Segment).length
    return arm.crosswalk ? arm.reach + CROSSWALK.depth + STOP_METERS : Math.min(arm.reach, length / 2)
  }
  const lanes: Lane[] = []
  /** Which side of which segment each lane drives, and where it sits among that side's lanes, left to right. */
  const laneSides: { segment: number; direction: number; rank: number; count: number }[] = []
  segments.forEach((segment, segmentIndex) => {
    const street = streets[segment.street] as StreetLine
    const directions = street.oneway === "both" ? [1, -1] : street.oneway === "forward" ? [1] : [-1]
    for (const direction of directions) {
      const fromNode = direction > 0 ? segment.start : segment.end
      const toNode = direction > 0 ? segment.end : segment.start
      const line = direction > 0 ? segment.line : [...segment.line].reverse()
      const startNode = nodes[fromNode] as StreetNode
      const endNode = nodes[toNode] as StreetNode
      const startArm = startNode.arms.find((arm) => arm.segment === segmentIndex && arm.outward === direction > 0) as Arm
      const toArm = endNode.arms.findIndex((arm) => arm.segment === segmentIndex && arm.outward !== direction > 0)
      let low = carClear(startNode, startArm)
      let high = segment.length - carClear(endNode, endNode.arms[toArm] as Arm)
      if (high - low < 0.2) {
        const middle = (low + high) / 2
        low = Math.max(0, middle - 0.1)
        high = Math.min(segment.length, middle + 0.1)
      }
      const offsets = laneOffsets(street, drivesOn)
      offsets.forEach((offset, rank) => {
        const laneLine = offsetLine(cutLine(line, low, high), offset)
        if (laneLine.length < 2) return
        lanes.push({ line: laneLine, length: lengthOf(laneLine), from: fromNode, to: toNode, toArm, busRoute: street.busRoute })
        laneSides.push({ segment: segmentIndex, direction, rank, count: offsets.length })
      })
    }
  })

  const turns: Turn[] = []
  nodes.forEach((_, nodeIndex) => {
    const incoming = lanes.flatMap((lane, index) => (lane.to === nodeIndex ? [index] : []))
    const outgoing = lanes.flatMap((lane, index) => (lane.from === nodeIndex ? [index] : []))
    for (const laneIn of incoming) {
      const inSide = laneSides[laneIn] as (typeof laneSides)[number]
      const others = outgoing.filter((laneOut) => laneSides[laneOut]?.segment !== inSide.segment)
      // A U-turn only where the street ends and there is nowhere else to go.
      const choices = others.length > 0 ? others : outgoing
      const bySide = new Map<string, number[]>()
      for (const laneOut of choices) {
        const side = laneSides[laneOut] as (typeof laneSides)[number]
        const key = `${side.segment}:${side.direction}`
        bySide.set(key, [...(bySide.get(key) ?? []), laneOut])
      }
      // Into every lane of each way out, so a car can move over where its own lane ahead is full.
      for (const options of bySide.values()) {
        const count = options.length
        const wanted = inSide.count > 1 ? Math.round((inSide.rank * (count - 1)) / (inSide.count - 1)) : Math.floor((count - 1) / 2)
        for (const laneOut of options) {
          const inLine = (lanes[laneIn] as Lane).line
          const outLine = (lanes[laneOut] as Lane).line
          const from = inLine.at(-1) as GroundPoint
          const to = outLine[0] as GroundPoint
          const alongIn = pointAt(inLine, Number.POSITIVE_INFINITY).along
          const alongOut = pointAt(outLine, 0).along
          const meet = crossing(from, alongIn, to, { x: -alongOut.x, z: -alongOut.z })
          const control =
            meet !== undefined && meet.t > 0 && meet.u > 0
              ? { x: from.x + alongIn.x * meet.t, z: from.z + alongIn.z * meet.t }
              : { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
          const line = quadratic(from, control, to, 8)
          turns.push({
            from: laneIn,
            to: laneOut,
            line,
            length: lengthOf(line),
            straight: alongIn.x * alongOut.x + alongIn.z * alongOut.z > 0.8,
            keepsLane: laneSides[laneOut]?.rank === wanted
          })
        }
      }
    }
  })

  const heads: SignalHead[] = []
  nodes.forEach((node, nodeIndex) => {
    if (!node.signalled) return
    node.arms.forEach((arm, armIndex) => {
      if (!arm.crosswalk || !lanes.some((lane) => lane.to === nodeIndex && lane.toArm === armIndex)) return
      const street = streets[(segments[arm.segment] as Segment).street] as StreetLine
      const { point, along } = pointAt(armPath(segments, arm), arm.reach + CROSSWALK.depth + STOP_METERS + 0.4)
      const kerb = rightOf(drivesOn === "right" ? { x: -along.x, z: -along.z } : along)
      const out = street.halfWidth + 0.8
      heads.push({ point: { x: point.x + kerb.x * out, z: point.z + kerb.z * out }, facing: along, node: nodeIndex, arm: armIndex })
    })
  })

  return { junctions: nodes.map(({ point, groups }) => ({ point, groups })), points, walkways, lanes, turns, heads }
}

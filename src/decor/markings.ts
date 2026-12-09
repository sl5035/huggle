import type { GroundPoint } from "../geo/projection"
import { type Arm, armPath, CROSSWALK, piecesBetween, pointAt, type StreetLine, streetGraph } from "./network"
import type { ToneName } from "../art/tones"
import type { PaintPiece } from "./plan"

const CENTRE_LINE = { width: 0.4, dash: 3, gap: 3, clear: 1.5 }

/** A rectangle around a middle point: halfLength along direction, halfWidth across it. */
function rectangle(middle: GroundPoint, along: GroundPoint, halfLength: number, halfWidth: number): PaintPiece["corners"] {
  const corner = (forward: number, side: number): GroundPoint => ({
    x: middle.x + along.x * forward - along.z * side,
    z: middle.z + along.z * forward + along.x * side
  })
  return [corner(-halfLength, -halfWidth), corner(halfLength, -halfWidth), corner(halfLength, halfWidth), corner(-halfLength, halfWidth)]
}

/** Zebra crosswalks on every way out of every junction, and a dashed line in centreTone down the middle of each street between them. */
export function roadMarkings(streets: readonly StreetLine[], centreTone: ToneName): PaintPiece[] {
  const paint: PaintPiece[] = []
  const { segments, nodes } = streetGraph(streets)

  for (const node of nodes) {
    for (const arm of node.arms) {
      if (!arm.crosswalk) continue
      const { point, along } = pointAt(armPath(segments, arm), arm.reach + CROSSWALK.depth / 2)
      const halfWidth = (streets[segments[arm.segment]?.street ?? 0] as StreetLine).halfWidth
      const across = halfWidth * 2 - CROSSWALK.edge * 2
      const stripes = Math.floor((across - CROSSWALK.stripe) / CROSSWALK.spacing) + 1
      for (let stripe = 0; stripe < stripes; stripe++) {
        const side = (stripe - (stripes - 1) / 2) * CROSSWALK.spacing
        const centre = { x: point.x - along.z * side, z: point.z + along.x * side }
        paint.push({ corners: rectangle(centre, along, CROSSWALK.depth / 2, CROSSWALK.stripe / 2), tone: "paintWhite" })
      }
    }
  }

  segments.forEach((segment, index) => {
    const clearOf = (arm: Arm | undefined): number => (arm?.crosswalk === true ? arm.reach + CROSSWALK.depth + CENTRE_LINE.clear : 0)
    const low = clearOf(nodes[segment.start]?.arms.find((arm) => arm.segment === index && arm.outward))
    const high = segment.length - clearOf(nodes[segment.end]?.arms.find((arm) => arm.segment === index && !arm.outward))
    for (let start = 0; start + CENTRE_LINE.dash <= segment.length; start += CENTRE_LINE.dash + CENTRE_LINE.gap) {
      const end = start + CENTRE_LINE.dash
      if (start < low || end > high) continue
      for (const { from, to, along } of piecesBetween(segment.line, start, end)) {
        const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
        const halfLength = Math.hypot(to.x - from.x, to.z - from.z) / 2
        paint.push({ corners: rectangle(middle, along, halfLength, CENTRE_LINE.width / 2), tone: centreTone })
      }
    }
  })
  return paint
}

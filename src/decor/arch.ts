import { LIGHT_LOOKS } from "../art/lights"
import type { GroundPoint } from "../geo/projection"
import { wallFrames } from "./ground"
import { wallLight } from "./lights"
import type { LightPlan, WallBlock, WallFrame } from "./plan"

/** True for a footprint the map marks as a triumphal arch, which is drawn as an arch rather than a block. */
export function isArch(tags: Readonly<Record<string, string>>): boolean {
  return tags["building"] === "triumphal_arch"
}

/**
 * Floodlights stand this far out from each face of an arch, low and high, each a share of its height up, so its
 * cornices are lit from above as its piers are from below; and a warmer lamp hangs under its vault.
 */
const FLOODLIGHT = { out: 3.5, heightShares: [0.3, 0.85], vaultShare: 0.45 }

/** The long wall of an arch's footprint, which faces out, and how far the footprint reaches behind it. */
function archFrame(outline: readonly GroundPoint[]): { frame: WallFrame; depth: number } | undefined {
  let longest: WallFrame | undefined
  for (const frame of wallFrames(outline, false)) if (longest === undefined || frame.length > longest.length) longest = frame
  if (longest === undefined) return undefined
  const frame = longest
  const depth = Math.max(
    1,
    ...outline.map((point) => -((point.x - frame.from.x) * frame.outward.x + (point.z - frame.from.z) * frame.outward.z))
  )
  return { frame, depth }
}

/** The lights of an arch: floodlights before and behind each pier, and a lamp under the vault, which glows warmer within. */
export function archLights(outline: readonly GroundPoint[], height: number): LightPlan[] {
  const arch = archFrame(outline)
  if (arch === undefined) return []
  const { frame, depth } = arch
  const lights: LightPlan[] = []
  for (const along of [frame.length * 0.15, frame.length * 0.85]) {
    for (const out of [FLOODLIGHT.out, -depth - FLOODLIGHT.out]) {
      for (const share of FLOODLIGHT.heightShares) lights.push(wallLight(frame, along, height * share, out, LIGHT_LOOKS.floodlight))
    }
  }
  lights.push(wallLight(frame, frame.length / 2, height * FLOODLIGHT.vaultShare, -depth / 2, LIGHT_LOOKS.vaultLamp))
  return lights
}

/**
 * A triumphal arch over its footprint: two piers, an attic across the top, a stepped curve under it, and cornices.
 * The opening runs through the long side, the way people walk under it.
 */
export function archBlocks(outline: readonly GroundPoint[], height: number): WallBlock[] {
  const arch = archFrame(outline)
  if (arch === undefined) return []
  const { frame, depth } = arch
  const length = frame.length
  const back = -depth
  const pier = length * 0.3
  const springing = height * 0.6
  const stone = "wallStone"
  return [
    { frame, along: [0, pier], height: [0, springing], out: [back, 0], tone: stone },
    { frame, along: [length - pier, length], height: [0, springing], out: [back, 0], tone: stone },
    { frame, along: [0, length], height: [springing, height * 0.93], out: [back, 0], tone: stone },
    { frame, along: [pier, pier + length * 0.07], height: [springing - height * 0.1, springing], out: [back, 0], tone: stone },
    {
      frame,
      along: [length - pier - length * 0.07, length - pier],
      height: [springing - height * 0.1, springing],
      out: [back, 0],
      tone: stone
    },
    {
      frame,
      along: [pier, pier + length * 0.03],
      height: [springing - height * 0.18, springing - height * 0.1],
      out: [back, 0],
      tone: stone
    },
    {
      frame,
      along: [length - pier - length * 0.03, length - pier],
      height: [springing - height * 0.18, springing - height * 0.1],
      out: [back, 0],
      tone: stone
    },
    { frame, along: [-0.15, pier + 0.15], height: [0, 0.7], out: [back - 0.15, 0.15], tone: "trim" },
    { frame, along: [length - pier - 0.15, length + 0.15], height: [0, 0.7], out: [back - 0.15, 0.15], tone: "trim" },
    { frame, along: [-0.2, length + 0.2], height: [springing + 0.3, springing + 0.6], out: [back - 0.2, 0.2], tone: "trim" },
    { frame, along: [-0.3, length + 0.3], height: [height * 0.93, height], out: [back - 0.3, 0.3], tone: "trim" }
  ]
}

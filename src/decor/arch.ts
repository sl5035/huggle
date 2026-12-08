import type { GroundPoint } from "../geo/projection"
import { wallFrames } from "./ground"
import type { WallBlock, WallFrame } from "./plan"

/** True for a footprint the map marks as a triumphal arch, which is drawn as an arch rather than a block. */
export function isArch(tags: Readonly<Record<string, string>>): boolean {
  return tags["building"] === "triumphal_arch"
}

/**
 * A triumphal arch over its footprint: two piers, an attic across the top, a stepped curve under it, and cornices.
 * The opening runs through the long side, the way people walk under it.
 */
export function archBlocks(outline: readonly GroundPoint[], height: number): WallBlock[] {
  let longest: WallFrame | undefined
  for (const frame of wallFrames(outline, false)) if (longest === undefined || frame.length > longest.length) longest = frame
  if (longest === undefined) return []
  // The footprint's depth: how far its corners reach behind the long wall, which faces out.
  const depth = Math.max(
    1,
    ...outline.map((point) => -((point.x - longest.from.x) * longest.outward.x + (point.z - longest.from.z) * longest.outward.z))
  )
  const frame = longest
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

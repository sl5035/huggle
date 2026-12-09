import { MODEL_SPOTS } from "../art/models"
import type { GroundPoint } from "../geo/projection"
import type { Random } from "../platform/random"
import { fromProp, onProp } from "./ground"
import type { Idler, PropPlacement } from "./plan"

/** People standing about talk in a ring this far across, each a step from the next. */
const GROUP = { radius: 0.75, most: 4 }

/** The people the placed models gather, each where the model seats or stands them. */
export function propIdlers(props: readonly PropPlacement[]): Idler[] {
  return props.flatMap((prop) =>
    (MODEL_SPOTS[prop.model] ?? []).map(({ at, facing, sits }) => ({
      ...onProp(prop, at),
      facing: fromProp(prop, facing[0], facing[1]),
      sits
    }))
  )
}

/** Two to four people standing in a ring about a point on the ground, facing one another. */
export function standingGroup(centre: GroundPoint, y: number, random: Random): Idler[] {
  const people = 2 + Math.floor(random.next() * (GROUP.most - 1))
  const turn = random.next() * Math.PI * 2
  return Array.from({ length: people }, (_, index) => {
    const angle = turn + (index / people) * Math.PI * 2
    const out = { x: Math.sin(angle), z: Math.cos(angle) }
    return { x: centre.x + out.x * GROUP.radius, y, z: centre.z + out.z * GROUP.radius, facing: { x: -out.x, z: -out.z }, sits: false }
  })
}

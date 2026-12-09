import type { LightLook } from "../art/lights"
import { MODEL_LIGHTS } from "../art/models"
import { onProp, onWall } from "./ground"
import type { LightPlan, PropPlacement, WallFrame } from "./plan"

/** The lights the placed models carry, each where the model's own lamp ends up. */
export function propLights(props: readonly PropPlacement[]): LightPlan[] {
  return props.flatMap((prop) => (MODEL_LIGHTS[prop.model] ?? []).map(({ at, look }) => ({ ...onProp(prop, at), look })))
}

/** A light on a wall: along it from its start, up from the ground, and out from its face. */
export function wallLight(frame: WallFrame, along: number, height: number, out: number, look: LightLook): LightPlan {
  const { x, z } = onWall(frame, along, out)
  return { x, y: height, z, look }
}

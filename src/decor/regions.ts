import type { ModelName } from "../art/models"
import type { ToneName } from "../art/tones"
import type { PlaceRegion } from "../geo/places"
import type { DrivingSide } from "./network"

/** What a region's streets carry beyond its buildings: the side traffic keeps to, the road paint, what stands at the curb. */
export interface RegionRules {
  drivesOn: DrivingSide
  centreLine: ToneName
  /** The light along the curb: a lamp post, or a utility pole that carries one. */
  streetLight: ModelName
  hydrants: boolean
  hotDogCarts: boolean
  /** Stalls at the curb, one every so many metres of street, or none. */
  stallEveryMeters: number | undefined
  /** The share of street walls with room that have a pair of vending machines against them. */
  vendingShare: number
}

export const REGION_RULES: Readonly<Record<PlaceRegion, RegionRules>> = {
  newYork: {
    drivesOn: "right",
    centreLine: "paintYellow",
    streetLight: "lamp",
    hydrants: true,
    hotDogCarts: true,
    stallEveryMeters: undefined,
    vendingShare: 0
  },
  japan: {
    drivesOn: "left",
    centreLine: "paintWhite",
    streetLight: "utilityPole",
    hydrants: false,
    hotDogCarts: false,
    stallEveryMeters: undefined,
    vendingShare: 0.25
  },
  westAfrica: {
    drivesOn: "right",
    centreLine: "paintWhite",
    streetLight: "lamp",
    hydrants: false,
    hotDogCarts: false,
    stallEveryMeters: 40,
    vendingShare: 0
  }
}

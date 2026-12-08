/** Every word a user can see, by key. A value may hold {placeholders}, which t() fills in. */
export const STRINGS = {
  "attribution.openStreetMap": "© OpenStreetMap contributors",
  "debug.framesPerSecond": "{count} fps",
  "map.loading": "Unfolding the neighborhood…",
  "map.failed": "The map didn't load. Reloading the page usually helps.",
  "view.turnLeft": "Turn the view left",
  "view.turnRight": "Turn the view right"
} as const

export type StringKey = keyof typeof STRINGS

/** The text for key, with each {name} replaced by values[name]. */
export function t(key: StringKey, values: Readonly<Record<string, string | number>> = {}): string {
  return STRINGS[key].replace(/\{(\w+)\}/g, (_whole, name: string) => {
    const value = values[name]
    if (value === undefined) {
      throw new Error(`t("${key}") was given no value for {${name}}`)
    }
    return String(value)
  })
}

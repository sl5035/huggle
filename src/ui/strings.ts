/** Every word a user can see, by key. A value may hold {placeholders}, which t() fills in. */
export const STRINGS = {
  "attribution.openStreetMap": "© OpenStreetMap contributors",
  "attribution.openStreetMapAndOverture": "© OpenStreetMap contributors, Overture Maps Foundation",
  "debug.framesPerSecond": "{count} fps",
  "map.loading": "Unfolding the neighborhood…",
  "map.failed": "The map didn't load. Reloading the page usually helps.",
  "view.turnLeft": "Turn the view left",
  "view.turnRight": "Turn the view right",
  "time.slider": "Time of day on the map",
  "time.am": "{hour}:{minute} am",
  "time.pm": "{hour}:{minute} pm",
  "time.backToNow": "Back to now",
  // Shop signs on the map: short, so they fit a shopfront in letters large enough to read.
  "sign.cafe": "CAFE",
  "sign.coffee": "COFFEE",
  "sign.bakery": "BAKERY",
  "sign.flowers": "FLOWERS",
  "sign.gelato": "GELATO",
  "sign.pizza": "PIZZA",
  "sign.pasta": "PASTA",
  "sign.sushi": "SUSHI",
  "sign.noodles": "NOODLES",
  "sign.tacos": "TACOS",
  "sign.burgers": "BURGERS",
  "sign.curry": "CURRY",
  "sign.bistro": "BISTRO",
  "sign.thai": "THAI",
  "sign.diner": "DINER",
  "sign.eats": "EATS",
  "sign.bar": "BAR",
  "sign.pub": "PUB",
  "sign.snacks": "SNACKS",
  "sign.deli": "DELI",
  "sign.bodega": "BODEGA",
  "sign.market": "MARKET",
  "sign.books": "BOOKS",
  "sign.clothes": "CLOTHES",
  "sign.salon": "SALON",
  "sign.wine": "WINE",
  "sign.records": "RECORDS",
  "sign.shoes": "SHOES",
  "sign.gifts": "GIFTS",
  "sign.games": "GAMES",
  "sign.paper": "PAPER",
  "sign.bikes": "BIKES",
  "sign.bank": "BANK",
  "sign.pharmacy": "PHARMACY",
  "sign.cleaners": "CLEANERS",
  "sign.gym": "GYM",
  "sign.theater": "THEATER",
  "sign.gallery": "GALLERY",
  "sign.hotel": "HOTEL",
  "sign.shop": "SHOP"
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

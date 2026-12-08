# Map data

Where Huggle's map comes from, what each source asks of us, and the one format everything is turned into. None of it is fetched yet: the scripts that fetch it come with the first real blocks.

## Rules

- **Fetched by scripts, never by the app.** A script run by hand fetches an area once, cleans it, checks it against the map format, and writes it to `data/`. The app only reads those files.
- **One format for real and made-up data.** The stand-in generator, for when a source cannot be reached, writes exactly what the fetch scripts write, so real data drops in without a change elsewhere.
- **No Google data,** and nothing made from it.
- **Credit on screen.** "© OpenStreetMap contributors", linked to https://www.openstreetmap.org/copyright, whenever OpenStreetMap data is drawn.

## The test area

About 0.75 × 0.65 km: west `-74.0035`, south `40.7280`, east `-73.9945`, north `40.7340`. It holds Washington Square Park, the NYU blocks east to University Place, and the West Village west to Seventh Avenue South (Bleecker, MacDougal, Christopher Street, Sheridan Square).

Scene coordinates are metres from the middle of Washington Square Arch (`-73.99712, 40.73116`): x grows east, z grows south, y up (`src/geo/projection.ts`).

## Sources

| Source | What we take | Licence and what it asks |
|---|---|---|
| OpenStreetMap | Buildings (footprints, `height`, `building:levels`), roads, footways, parks, water, shops and amenities with their tags | ODbL. Credit "© OpenStreetMap contributors". A database derived from it that is used publicly (such as the files in `data/` once the app ships) must be offered under the ODbL too; images drawn from it need only the credit. |
| NYC Open Data: building footprints (`5zhs-2jue`) | Footprints, `height_roof` and `ground_elevation` in **feet**, `construction_year` (which helps tell a brownstone from a tower) | NYC Open Data terms of use. Free to use; credited anyway. Read the terms again before any public release. |
| NYC Open Data: Forestry Tree Points (`hn5i-inap`) | Street trees as kept up to date: species (`genusspecies`), trunk diameter (`dbh`), position | As above |
| NYC Open Data: 2015 Street Tree Census (`uvpi-gqnh`) | The older census, with common names and health. 866 trees in the test area. | As above |

Heights in feet are turned into metres (× 0.3048) by the fetch script, so the map format holds metres only.

## What answers from here

Checked on 2026-12-08 from the development machine.

| Endpoint | Result |
|---|---|
| `overpass-api.de` | Refused: "You are permanently banned from overpass-api.de". |
| `overpass.kumi.systems`, `overpass.private.coffee` | Answer, but with a server-side database error. |
| `overpass.osm.ch` | Answers, but holds Switzerland only. |
| `maps.mail.ru` Overpass | Timed out (504). |
| `api.openstreetmap.org/api/0.6/map.json?bbox=…` | Works. Fine for a one-off download of a small area: the API's usage policy forbids heavy use, and its capabilities allow at most 0.25 square degrees per request. In a sample of 0.0015° × 0.001°, all 11 buildings carried a height or a level count. |
| `data.cityofnewyork.us` (Socrata) | Works for all three datasets above. |

So the test area is fetched from the OpenStreetMap API in one or a few small requests. A larger area later should come from a regional extract (such as Geofabrik's New York file), downloaded once and cut locally, rather than from many API calls.

## The map format

`src/map/schema.ts` holds it, with tests in `test/map/schema.test.ts`. One file per area: a GeoJSON `FeatureCollection` in longitude and latitude, with

- `area`: a name, a bounding box (west, south, east, north), and the sources to credit;
- `features`, each with a `kind`:
  - `building`: a polygon, `heightMeters`, an optional `yearBuilt`, and OpenStreetMap's `tags`;
  - `road`: a line, its `highway` class, and `tags`;
  - `area`: a polygon used as a `park`, `water` or `plaza`, and `tags`;
  - `tree`: a point, an optional `species` and `trunkDiameterCm`;
  - `place`: a point (a shop, a café, a florist) and its `tags`, which the decoration rules read.

Every ring must end where it starts, coordinates must be real longitudes and latitudes, and every height must be above zero. A file that breaks the format is refused when it is read.

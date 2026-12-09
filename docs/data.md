# Map data

Where Huggle's map comes from, what each source asks of us, and the one format everything is turned into. `pnpm map:fetch` (`scripts/fetchMap.ts`) fetched the test area on 2026-12-08 into `data/washington-square.geojson`, from OpenStreetMap and New York's own data. `pnpm place:fetch <place>` (`scripts/fetchPlace.ts`) builds a place from global data alone, which works anywhere on Earth: it fetched `west-village`, `shimokitazawa` and `yaba` the same day.

## Rules

- **Fetched by scripts, never by the app.** A script run by hand fetches an area once, cleans it, checks it against the map format, and writes it to `data/`. The app only reads those files.
- **One format, checked twice.** The script checks what it writes against the map format, and the app checks the file again when it reads it.
- **No Google data,** and nothing made from it.
- **Credit on screen.** "© OpenStreetMap contributors", linked to https://www.openstreetmap.org/copyright, whenever OpenStreetMap data is drawn. A place built from global data shows "© OpenStreetMap contributors, Overture Maps Foundation" instead, linked to Overture's attribution page, which names every source, as Overture's own map does.
- **Each file names its sources.** The `sources` of a map file list every source it holds, with the notice each asks for.

## The test area

About 0.75 × 0.65 km: west `-74.0035`, south `40.7280`, east `-73.9945`, north `40.7340`. It holds Washington Square Park, the NYU blocks east to University Place, and the West Village west to Seventh Avenue South (Bleecker, MacDougal, Christopher Street, Sheridan Square).

Scene coordinates are metres from the middle of Washington Square Arch (`-73.99712, 40.73116`): x grows east, z grows south, y up (`src/geo/projection.ts`).

## Sources

| Source | What we take | Licence and what it asks |
|---|---|---|
| OpenStreetMap | Buildings (footprints, `height`, `building:levels`), roads, footways, parks, water, shops and amenities with their tags | ODbL. Credit "© OpenStreetMap contributors". A database derived from it that is used publicly (such as the files in `data/` once the app ships) must be offered under the ODbL too; images drawn from it need only the credit. |
| NYC Open Data: building footprints (`5zhs-2jue`) | Footprints, `height_roof` and `ground_elevation` in **feet**, `construction_year` (which helps tell a brownstone from a tower) | NYC Open Data terms of use. Free to use; credited anyway. Read the terms again before any public release. |
| NYC Open Data: Forestry Tree Points (`hn5i-inap`) | Street trees as kept up to date: species (`genusspecies`), trunk diameter (`dbh`), position | As above |
| NYC Open Data: 2015 Street Tree Census (`uvpi-gqnh`) | Not used: the Forestry points are kept more up to date. The older census has common names and health; 866 trees in the test area. | As above |

Heights in feet are turned into metres (× 0.3048) by the fetch script, so the map format holds metres only.

## Places from global data

`src/geo/places.ts` lists the places with a map, each with its bounding box, its origin (where the camera starts, and the zero of its metres), its time zone and its weather station, if the National Weather Service has one. `?place=` picks one; Washington Square is the default.

| Place | Bounding box (west, south, east, north) | Origin |
|---|---|---|
| `west-village` | The test area's | Washington Square Arch |
| `shimokitazawa`, Tokyo | `139.6629, 35.6586, 139.6712, 35.6645` | The south exit's shopping street, `139.6675, 35.66062` |
| `yaba`, Lagos | `3.3708, 6.5050, 3.3776, 6.5109` | `3.3742, 6.50795` |

| Source | What we take | Licence and what it asks |
|---|---|---|
| OpenStreetMap, from the API as above | Everything the New York script takes from it, and trees mapped as points (`natural=tree`), with `species` or `genus` and the trunk from `circumference` | ODbL, as above |
| Overture Maps, buildings theme, release `2026-11-18.0` | Heights (`height`, else `num_floors` × 3.2 m) for OpenStreetMap's buildings that have none; buildings OpenStreetMap lacks, traced from satellite images by Microsoft and Google and from other open sets | ODbL. Some of its sources ask for their own notice: Google Open Buildings and the East Asian buildings of Shi et al. are CC BY 4.0, Microsoft's footprints are ODbL, and USGS lidar heights are public domain |
| Overture Maps, places theme, same release | Businesses: name, English name, category, how sure Overture is of them, whether they have closed | Each source its own: Meta, Microsoft, BrightQuery, Uberall, PinMeTo and DAC under CDLA Permissive 2.0, Foursquare under Apache 2.0 (its notice kept in the file and in `data/README.md`), AllThePlaces under CC0 |

- **Read straight from Overture's public files** on Amazon S3 (`s3://overturemaps-us-west-2/release/…`), with DuckDB and no key: a minute or so per place, reading only the row groups whose boxes overlap the place.
- **A source not checked stops the script.** `overtureCredits` in `scripts/overture.ts` holds the notice of each source met so far, from https://docs.overturemaps.org/attribution/, and refuses any other until its licence is read and its notice added.
- **Heights nobody measured are estimated** (`scripts/heights.ts`): the median storeys of up to eight measured buildings within 150 m, when there are at least three, else storeys from the building's kind and footprint, a storey more or less by a roll seeded from its id, at 3.2 m a storey. The file says how many.
- **Businesses only where OpenStreetMap has none:** one Overture is at least 60% sure of, not closed, whose category has a shopfront (cafés, restaurants, bars, shops, salons; not offices, schools or clinics), and with no OpenStreetMap place of the same name within 30 m. Their categories become the OpenStreetMap tags the shopfront rules read.
- **A sign takes `name:en`** when the font cannot draw the name, so Japanese shops with an English name in either source show it.

What the three files hold:

| Place | Buildings | Heights estimated | Places (from Overture) | Roads and paths | Trees |
|---|---|---|---|---|---|
| `west-village` | 876 (2 traced) | 3 | 1,970 (716) | 215 | 467 |
| `shimokitazawa` | 1,994 (65 traced) | 1,698 | 1,844 (1,237) | 268 | 2 |
| `yaba` | 1,105 (200 traced) | 1,104 | 19 (14) | 72 | 0 |

## What the fetch script keeps

Tested in `test/scripts/` on small files written for the tests.

- **Buildings** whose middle lies inside the test area, kept whole rather than cut at its edge. Height: OpenStreetMap's `height`, else NYC's `height_roof` for the same building (matched on `nycdoitt:bin`), else 3.2 m a level, else 10 m. NYC's `construction_year` becomes `yearBuilt`.
- **Roads and paths** of the classes drawn, cut at the edge of the area. Sidewalks drawn as footways, crossings and traffic islands are left out (the ground is sidewalk everywhere), and so is anything in a tunnel or below ground.
- **Areas** tagged as park, garden, playground, grass and the like (`park`), fountains and water (`water`), and squares, pitches and pedestrian areas (`plaza`). A multipolygon is kept only when every one of its ways is closed.
- **Places**: anything with a `shop`, `amenity`, `tourism`, `leisure`, `historic`, `craft` or `office` tag, as a point; a building with such a tag also gives a place at its middle. Subway entrances, street lamps and fire hydrants mapped as points are kept too, so the decoration puts them where they really stand.
- **Trees** from the Forestry points that stand whole (`tpstructure` "Full"), with the species and the trunk diameter in centimetres.
- Only the tags the drawing will read are kept, so the file stays about 1 MB.

## The weather

The one call the app makes at runtime. It is not map data, and nothing of it is kept in `data/`.

| Source | What we take | Licence and what it asks |
|---|---|---|
| National Weather Service API (`api.weather.gov`) | The latest 12 observations at station KJRB, New York Downtown Manhattan (`-74.009, 40.7012`), 3 km south of the arch: the time, the description, what is falling and how hard, the cloud layers and the visibility in metres | A work of the US government, in the public domain: free to use with no key, and no credit asked, though it is credited anyway. The service asks clients to name themselves in a User-Agent header, which a browser does not let a page set. |

- **Asked from the browser,** through `platform/http.ts`, when the app opens and every 10 minutes after; `?weather=` sets the weather by hand and asks for nothing. The request names only the station. The service sees the address it comes from, as any server does; the native app should ask through Huggle's own server.
- **Checked on the way in.** `readWeather` in `src/life/weather.ts` reads only the fields above, with zod, and takes the newest observation that reports anything if it is under three hours old: about one in seven reports nothing at all. Tested in `test/life/weather.test.ts` on a real observation of light rain, cut down, and samples written for the tests.
- **Central Park's own station (KNYC) was passed over:** on 2026-12-08 its latest observation was three hours old and reported no sky.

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
| `s3://overturemaps-us-west-2` (Overture's public files) | Works with no key, read by DuckDB. |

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

# Huggle

Huggle is a location-sharing app for close friends and couples, where the map is a cozy, living pixel-art city. Opening it is like peeking into a tiny, warm world: people walking their dogs, cabs waiting at the lights, steam rising from a café, and your people among them, each a little chibi character doing what they are doing right now. Tap one to send them a huggle.

This repository is the web prototype. It starts in New York, around Washington Square Park and the West Village, and is trying out places elsewhere built from global map data alone.

## Status: living streets, drawn as pixel art

What works today:

- **The real neighbourhood.** Washington Square Park, the NYU blocks and the West Village to Seventh Avenue South: 832 buildings at squashed real heights, the streets, the park paths and the fountain, from OpenStreetMap and NYC Open Data. A Web Worker turns them into meshes.
- **The pixel look.** The city is drawn at low resolution in flat light steps that lean purple, outlined from depth and normals, and scaled up with hard edges: each art pixel is a crisp square three CSS pixels wide, two on a phone.
- **Streets that feel lived in.** Every building takes a facade from its age and height, so no two neighbours match: brownstones with stoops, brick walk-ups with fire escapes, cast-iron fronts. Windows have flower boxes and AC units, and the roofs, each behind its parapet, carry water towers, gardens, skylights, sun loungers and decks strung with bulbs. Shops and cafés from the map get big signs with their own names in pixel letters, striped awnings and tables on the sidewalk. The streets have zebra crosswalks and dashed yellow centre lines. Street trees stand where the city's records put them, with benches, lamps, hydrants, subway stairs, hot dog carts and the Washington Square Arch.
- **Streets that are alive.** People walk the sidewalks and park paths, wait for the light, cross on the walk signal, step into shops and out again, sit on benches and walk their dogs. Cars, taxis and buses keep to their lanes, queue at red and take turns through junctions. People sit two to a café table, picnic on blankets on the park's lawns, stand about on roof decks and gather in small groups on the plazas, and the fountain plays. Pigeons peck and take off, steam rises from vents, flags and laundry stir, cats sit on stoops, a balloon drifts over the arch and planes cross high above. How busy it is follows the hour and the day in New York, and only what the camera sees, plus a margin, is simulated.
- **Light that follows the day.** The light comes from where the sun stands over Washington Square right now, so mornings and evenings turn gold and nights fall at the real sunset. Dusk turns the streets lilac and night a deep blue, each wall keeping its own lightness under a moon that still gives it a lit side, and the park stays green. Then the lights take over: windows come on one by one in warm yellows, amber, rose and the flicker of a television, and go dark again toward dawn; cafés, bars and restaurants burn neon in pink, red, green and cyan; and every street lamp, shop window, doorway, roof deck, headlight and the fountain throws a pool of light in hard pixel steps, in which brick is brick again. The slider at the top left picks another hour of the day; `?hour=` and `?date=` set the moment in the address.
- **New York's weather.** The app reads the latest observations from the National Weather Service's station in Downtown Manhattan every 10 minutes. Cloud flattens the light, rain falls in slanted pixel streaks, sends people under umbrellas or indoors and empties the café tables and picnic blankets, snow drifts down and settles on the roofs and sidewalks, and fog lies in the streets. `?weather=` sets it by hand.
- **Places beyond New York.** `?place=shimokitazawa` opens Shimokitazawa in Tokyo, `?place=yaba` opens Yaba in Lagos, and `?place=west-village` opens the same blocks as the default map, built from OpenStreetMap and Overture Maps alone, with no city's own data. Each follows its own clock and sun, and is built in its region's style: Tokyo's houses under pitched roofs and its utility poles, Lagos's tin roofs and kiosks. Well-mapped places look rich, and thinly mapped ones plainer, with heights estimated where nobody measured them.
- **A camera that never shimmers.** Drag to pan, pinch or scroll to zoom, and turn the view a quarter at a time with the buttons or Q and E. The camera moves in whole art pixels and slides the image by the fraction left over, so panning is smooth and still scenery stays the same pixel for pixel, by day and by lamplight.

Not built yet: the zoom levels, and friends and huggles. The plan is in [docs/roadmap.md](docs/roadmap.md).

## How it works

- **Real places, original art.** Streets, buildings, parks and shops come from OpenStreetMap, and street trees and building heights from NYC Open Data. Scripts fetch them once and keep them as GeoJSON: the app never calls those services itself. Its one call at runtime is for the weather, from the National Weather Service, and it carries nothing about you. Every model and character is made for Huggle.
- **A real 3D scene, drawn as pixel art.** three.js draws the city small, lit in a few flat steps with shadows that lean purple. The image is scaled up with hard edges, and the camera moves in whole pixels so nothing shimmers.
- **Mock friends.** There is no backend yet. Friends are made-up people with simulated days, and no real location is collected.

## Run it

You need Node 24 and [pnpm](https://pnpm.io) 11.

```bash
pnpm install
pnpm dev            # http://localhost:5173
pnpm dev --host     # also on your local network, to open on a phone on the same Wi-Fi
```

Drag to pan, scroll or pinch to zoom, and press Q and E (or the buttons) to turn. The arrow keys pan and + and − zoom. The slider at the top left shows the streets at another hour of the day, and Back to now follows the clock where the map is again. In development, a frame-rate readout shows in the top-right corner.

How busy the streets are follows the hour and the day in New York: a weekday has its morning and evening rush, and a weekend sleeps in and fills the park in the afternoon. Settings in the address hold the streets steady: `?hour=17.5` and `?date=2026-06-10` fix the moment (whichever is missing is taken from now where the map is), and `?still` holds every walker and car where it starts, so each frame is the same. `?weather=clear`, `cloudy`, `rain`, `snow` or `fog` sets the weather instead of asking New York's.

## Development

```bash
pnpm check      # lint, format check, typecheck and every unit test: run it before every commit
pnpm e2e        # the browser tests, in Google Chrome; their screenshots land in screenshots/
pnpm format     # rewrite files to the formatter's style
pnpm map:fetch  # fetch the test area again into data/ (rarely: the OpenStreetMap API is not for heavy use)
pnpm place:fetch shimokitazawa  # build a place from OpenStreetMap and Overture alone into data/ (as rarely)
```

Work is branched from `dev` and merged back into `dev`. `dev` goes to `main` only for a release.

## Layout

- `src`: the app. `render/` draws, `ui/` holds every word on screen, and `art/`, `geo/`, `map/`, `decor/`, `life/` and `meshing/` are plain data and logic that never touch three.js or the page.
- `scripts`: the data scripts, run by hand. `data`: the map they wrote.
- `test`: unit tests. `e2e`: browser tests that read the pixels of a real page.
- `docs`: the brief, the art direction, the roadmap and the data sources.
- `reference`: reference art by other people, kept out of git.

## Data and credits

Map data © OpenStreetMap contributors, available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/). Street trees and building heights from [NYC Open Data](https://opendata.cityofnewyork.us). Outside New York's own map, buildings, heights and businesses also come from [Overture Maps](https://docs.overturemaps.org/attribution/), whose sources each file names. Weather from the [National Weather Service](https://www.weather.gov/documentation/services-web-api), in the public domain. The map in `data/` is derived from both and is available under the ODbL; [docs/data.md](docs/data.md) has the sources and what each asks of us.

## Documentation

- [docs/brief.md](docs/brief.md): what Huggle should be, as its owner wrote it.
- [docs/art-direction.md](docs/art-direction.md): the reference art, what Huggle takes from it, the palette and the scale.
- [docs/roadmap.md](docs/roadmap.md): the build plan, with the check for each step.
- [docs/data.md](docs/data.md): the data sources and their licences.
- [CLAUDE.md](CLAUDE.md): the rules the code follows.

## Licence

Not chosen yet. Until one is, all rights are reserved.

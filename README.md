# Huggle

Huggle is a location-sharing app for close friends and couples, where the map is a cozy, living pixel-art city. Opening it is like peeking into a tiny, warm world: people walking their dogs, cabs waiting at the lights, steam rising from a café, and your people among them, each a little chibi character doing what they are doing right now. Tap one to send them a huggle.

This repository is the web prototype. It starts in New York, around Washington Square Park and the West Village.

## Status: foundations

What works today:

- **The pixel pipeline.** A 3D scene is drawn at low resolution and scaled up with hard edges, so each art pixel is a crisp square three CSS pixels wide. Colours come through exactly: the sky on screen is the palette's sky, to the last bit.
- **A stand-in scene.** Four blocks around a crossing, under an orthographic camera at 30° pitch. There is no real map yet.
- **The groundwork for the map.** A projection from longitude and latitude to metres around Washington Square Arch, and the one data format that fetched and generated maps will share.

Not built yet: the real map data, toon lighting and outlines, panning, zooming and rotating, facades and street details, people and traffic, the zoom levels, friends and huggles, time of day and weather. The plan is in [docs/roadmap.md](docs/roadmap.md).

## How it works

- **Real places, original art.** Streets, buildings, parks and shops come from OpenStreetMap, and street trees and building heights from NYC Open Data. Scripts fetch them once and keep them as GeoJSON: the app never calls those services itself. Every model and character is made for Huggle.
- **A real 3D scene, drawn as pixel art.** three.js draws the city small, lit in a few flat steps with shadows that lean purple. The image is scaled up with hard edges, and the camera moves in whole pixels so nothing shimmers.
- **Mock friends.** There is no backend yet. Friends are made-up people with simulated days, and no real location is collected.

## Run it

You need Node 24 and [pnpm](https://pnpm.io) 11.

```bash
pnpm install
pnpm dev            # http://localhost:5173
pnpm dev --host     # also on your local network, to open on a phone on the same Wi-Fi
```

In development, a frame-rate readout shows in the top-right corner.

## Development

```bash
pnpm check    # lint, format check, typecheck and every unit test: run it before every commit
pnpm e2e      # the browser tests, in Google Chrome; their screenshots land in screenshots/
pnpm format   # rewrite files to the formatter's style
```

Work is branched from `dev` and merged back into `dev`. `dev` goes to `main` only for a release.

## Layout

- `src`: the app. `render/` draws, `ui/` holds every word on screen, and `art/`, `geo/` and `map/` are plain data and logic that never touch three.js or the page.
- `test`: unit tests. `e2e`: browser tests that read the pixels of a real page.
- `docs`: the brief, the art direction, the roadmap and the data sources.
- `reference`: reference art by other people, kept out of git.

## Data and credits

Map data © OpenStreetMap contributors, available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/). Street trees and building heights from [NYC Open Data](https://opendata.cityofnewyork.us). Neither is in the repository yet; [docs/data.md](docs/data.md) has the sources and what each asks of us.

## Documentation

- [docs/brief.md](docs/brief.md): what Huggle should be, as its owner wrote it.
- [docs/art-direction.md](docs/art-direction.md): the reference art, what Huggle takes from it, the palette and the scale.
- [docs/roadmap.md](docs/roadmap.md): the build plan, with the check for each step.
- [docs/data.md](docs/data.md): the data sources and their licences.
- [CLAUDE.md](CLAUDE.md): the rules the code follows.

## Licence

Not chosen yet. Until one is, all rights are reserved.

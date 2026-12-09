# CLAUDE.md

Guidance for Claude Code when working in this repository. It stands alone: the pages in `docs/` go deeper, and nothing here depends on them.

## What this is

**Huggle** is a location-sharing app for close friends and couples. Its map is a cozy, living pixel-art city: opening it should feel like peeking into a tiny, warm world where your people are, not like checking up on them. It starts in New York City, around Washington Square Park and the West Village, and is to reach every city on Earth from open data.

This repository is the web prototype. It finds out what works before the final iOS stack (Unity, Godot, or Swift and Metal) is chosen.

- **A browser, no backend.** Vite, TypeScript and three.js on WebGL2. Friends are made-up data with simulated movement. No real location is collected or sent anywhere. The one call to an outside service is New York's weather, from the National Weather Service, which carries nothing about the person using the app.
- **Real places, original art.** Streets, buildings and shops come from OpenStreetMap, Overture Maps and, in New York, NYC Open Data, fetched by scripts and kept in the repository. Every model, character and texture is made here.
- **A real 3D scene drawn as pixel art.** The scene is drawn small, then scaled up with hard edges, under an orthographic camera that moves in whole pixels.

**What shapes every decision.** Huggle competes on warmth, not accuracy. When a choice trades accuracy for charm (squashed buildings, wider streets, bigger signs), choose charm. Two things never give way: a friend is shown where they are, and a friend can be found at a glance. And it must feel alive: a frame of an empty, still street is a regression even when nothing is broken.

The budget is 60 fps in a laptop browser and smooth on a mid-range phone at street zoom, with no shimmer while panning. Work that adds geometry, agents or render passes measures the frame rate before and after.

## Architecture

| Part | Runs as | Owns | Never does |
|---|---|---|---|
| **World** (`art/`, `geo/`, `map/`, `decor/`, `life/`, `meshing/`) | Plain TypeScript: in the page, in a worker, or under Node in a test | The palette and models as data, positions, the map format, the decoration rules, the life of the streets, the map turned into triangles | Import three.js or touch the page |
| **Renderer** (`render/`) | The page's main thread, three.js on WebGL2 | Meshes, materials, the pixel pipeline, the camera | Decide what happens in the world, or hold words a user reads |
| **Interface** (`ui/`) | DOM over the canvas | Every word on screen, buttons, the map credit | Draw into the 3D scene or import three.js |
| **Seams** (`platform/`) | Wherever the code that is handed them runs | The clock, frames, timers, randomness, the network | Hold product logic |

`main.ts` builds the seams and wires the parts together. `mapWorker.ts` reads the map file and meshes it in a Web Worker, off the main thread.

```
src/          the app
scripts/      the data scripts, run by hand under Node: `pnpm map:fetch`
data/         the map they wrote, GeoJSON under the ODbL; the app reads it and nothing else
test/         unit tests (Vitest), one folder per folder of src/ and scripts/, and the test that pins the lint
e2e/          browser tests (Playwright): screenshots, and what only real pixels can show
docs/         the brief, the art direction, the roadmap, the data sources
reference/    reference art by other people: git-ignored, never shipped, never copied
```

Inside `src/`:

| Folder | Holds |
|---|---|
| `platform/` | The seams: `clock.ts`, `frameLoop.ts`, `random.ts`, which is seeded, and `http.ts` |
| `art/` | The palette (`palette.ts`), the tones derived from it (`tones.ts`), the props as boxes (`models.ts`), people, animals and vehicles as boxes that swing (`figures.ts`), how each kind of light shines after dark (`lights.ts`), the sign letters (`font.ts`), the words never shown (`words.ts`) |
| `geo/` | Longitude and latitude to metres around a place's origin, and back; the places with a map and the region each lies in (`places.ts`) |
| `map/` | The map format (`schema.ts`): one GeoJSON shape, checked when a file is read |
| `decor/` | The decoration rules (`planCity` in `city.ts`): from the map's shapes and tags to a plan of facades, shopfronts, signs, street props, trees, roofs, road paint and the arch, in the region's style (`regions.ts`), the lights that shine after dark (`lights.ts`), the people who stay where they are (`idlers.ts`), and the lanes, turns and walkways (`network.ts`) |
| `life/` | The life of the streets (`createTown` in `town.ts`): walkers, traffic, the signals, those who sit and stand about, the fountain, pigeons, steam, flags and the sky, simulated only where the camera sees, plus a margin; the hour and the daylight where the map is, and the weather in New York |
| `meshing/` | The map and its plan turned into flat-shaded triangles in chunks (`mapMesh.ts`): ground, buildings squashed, walls, props, signs; and its lights as numbers in a row (`lights.ts`) |
| `render/` | The pixel pipeline (`pixelRenderer.ts`), the camera rig (`cameraRig.ts`), the toon material, the map scene, the figures as one instanced mesh (`lifeLayer.ts`), the lights as two more, those of the map and those that move (`lightLayer.ts`) |
| `ui/` | All user-facing text (`strings.ts` and `t()`), the overlay, pointer, wheel and key input, the styles |

**Built:** the test area fetched from OpenStreetMap and NYC Open Data into `data/`; meshing in a worker; the pipeline that draws a scene small, outlines it from its normals and each pixel's depth on its own face's plane, and scales it up so every art pixel covers a whole number of device pixels; toon lighting in four steps toward shadow purple, lit from where the sun stands over New York at the moment, golden at the ends of the day, lilac at dusk and deep blue at night, under a moon opposite the sun and with the parks still green; after dark, windows lit in several colours, neon over the shops where people eat and drink, signs lit from within, and a light for every lamp, shop window, doorway, roof deck, headlight and signal, each lighting what is near it in three hard steps, the strongest alone where they overlap; an orthographic camera at 16° yaw and 30° pitch, snapped to the art-pixel grid with the leftover fraction applied when scaling up, its corners snapped in the vertex shader, and outlines and lamplight read from a depth that is the same in every frame, so panning never shimmers; pan, pinch and wheel zoom, and quarter turns; buildings pulled back from the street; facades in four styles with windows, doors, cornices and fire escapes; shopfronts with awnings from the map's tags and signs that carry the shop's own name; crosswalks and centre lines; street trees, benches, lamps, hydrants, subway stairs, and flat roofs behind parapets with water towers, gardens, skylights, sun loungers and decks; the first Washington Square Arch, floodlit; people who walk, wait at crossings, go into shops, sit on benches and walk dogs, and people who stay: two at each café table, picnics on the lawns, company on the roof decks, groups round a lamp on each plaza; a fountain that plays; cars, taxis and buses that keep to their lanes and stop at red; pigeons, steam, flags, laundry, cats, a balloon and planes; busyness that follows the hour and the day of the week in New York; New York's weather read from the National Weather Service, with cloud, rain, snow and fog drawn, fewer people out in rain and snow, nobody sitting out in either, and umbrellas; the overlay with the map credit, a time slider that picks an hour of the day or follows the clock, and, in development, a frame-rate readout; three places built from OpenStreetMap and Overture alone, picked with `?place=`: the West Village, Shimokitazawa in Tokyo and Yaba in Lagos, each with its own time zone and sun, and each built in its region's style: Japan's houses, flats and shop buildings under pitched roofs, with utility poles and wires, drink machines and traffic on the left, and West Africa's bungalows and storey buildings under tin roofs, with window grilles and kiosks. **Not built:** a map that streams in tiles, the zoom levels and friends.

### Dependency rules

The lint enforces these (`LAYERS` in `eslint.config.js`), and a test pins the lint (`test/lint/boundaries.test.ts`). A change to a rule is also a change to that test.

```
platform/   nothing of src; everything may import it
art/        nothing of src
geo/        platform
map/        geo, platform
decor/      art, map, geo, platform
life/       art, decor, map, geo, platform
meshing/    art, decor, map, geo, platform
render/     art, life, meshing, map, geo, platform, and three.js
ui/         art, map, geo, platform
main.ts and mapWorker.ts   the entry files: they wire the rest, and nothing imports them
scripts/    the world code of src/ (art, geo, map, decor, life, meshing); they may reach the network
```

- A new folder of `src/` needs a row in `LAYERS` first. Only the entry files (`ENTRIES`: `main.ts`, `mapWorker.ts`) sit directly in `src/`.
- **Only `platform/` may read the clock, draw a random number, schedule a frame or a timer, or reach the network.** That covers `performance`, `Date.now()`, `new Date()`, `Math.random()`, `requestAnimationFrame`, `setTimeout`, `fetch` and three.js's `Clock`. Everything else is handed a clock and a seeded random source, so a given time and seed draw the same frame on every run, which is what makes screenshots comparable. Unit tests follow the same rule. The data scripts are the one exception: they run by hand under Node, and fetch.
- World code (`art/`, `geo/`, `map/`, `decor/`, `life/`, `meshing/`) never imports three.js or touches the page, so the simulation can move into a worker and the logic can be carried to the native app.

## Non-negotiables

Breaking any of these is a regression even when tests pass.

- **Trust comes first.** Sharing is mutual and opt-in. Ghost mode, freezing a location, sharing only the neighbourhood and removing a friend are always one step away. No stranger ever appears on the map. No ads, no analytics, no selling location data.
- **Caring words.** User-facing text never says "track", "spy" or "watch", in any form. Every string a user can see lives in `src/ui/strings.ts`, and `test/ui/strings.test.ts` fails on those words. The one exception is shop names, which are map data drawn in sign letters: a name with one of those words is not shown (`UNCARING_WORDS` in `src/art/words.ts`).
- **Made-up people.** Pedestrians and mock friends are fictional and never stand for real people.
- **Original art only.** Nothing is copied from Stardew Valley, Nintendo, or the reference art (an eBoy-style pixel city, a Shutterstock voxel street, Max Gogh's voxel characters, isopolis). Reference images stay in `reference/`, which git ignores.
- **No Google map data.** Never Google Maps or Google 3D tiles, nor anything made from them, which rules out the output of isometric.nyc and isopolis.
- **Credit the map.** "© OpenStreetMap contributors" is on screen whenever OpenStreetMap data is, and "© OpenStreetMap contributors, Overture Maps Foundation" for a place built with Overture. Each map file lists every source it holds with the notice it asks for. Map data in the repository stays under the ODbL.
- **No map calls at runtime.** The app reads data files that scripts built. It never calls OpenStreetMap, Overpass, Overture or NYC Open Data itself. Its one call at runtime is for New York's weather (`life/weather.ts`, through `platform/http.ts`): a fixed station's latest observations, asking nothing and sending nothing about the person using it.
- **Licences are checked before code is reused.** No GPL, AGPL or CC-BY-SA code. Code adapted from an MIT or Apache project keeps its notice in `NOTICE`. `KodyJKing/hello-threejs` has no licence: read it, never copy from it.
- **Positions stay true.** Buildings may be squashed and streets widened, but a longitude and latitude always land on the same spot, so a friend stands on the right corner.
- **Friends stay findable.** A friend is drawn above buildings, with a glow where something hides them. No decoration covers a friend.
- **Pixels stay put.** Panning never shimmers: the camera moves in whole art pixels.
- **No grey, no black.** Every colour comes from the palette or is derived from it, and shadows and outlines lean toward shadow purple.

## Commands

- `pnpm install` installs everything.
- `pnpm check` runs the lint, the format check, the typecheck and every unit test. **It must pass before every commit.** It does not run the browser tests.
- `pnpm format` rewrites files to the formatter's style.
- `pnpm dev` serves the app at http://localhost:5173 and reloads it as files change. `pnpm dev --host` also serves it on the local network, to open on a phone on the same Wi-Fi.
- `pnpm build` builds the app into `dist/`, and `pnpm preview` serves that build.
- `pnpm e2e` starts the app and runs the browser tests in the installed Google Chrome, one page at a time so the frame-rate test has the GPU to itself. They write their screenshots to `screenshots/`.
- `pnpm map:fetch` fetches the test area again from OpenStreetMap and NYC Open Data and rewrites `data/washington-square.geojson`. Run it by hand, rarely: the OpenStreetMap API is not for heavy use.
- `pnpm place:fetch <place>` builds a place in `src/geo/places.ts` from OpenStreetMap and Overture alone into `data/<place>.geojson`, in a minute or so. The same care applies.

## Testing

- **Unit tests cover the world and the rules.** They run under Node with no network, no clock and no page, and use the seams: a fixed clock, `createRandom(seed)`.
- **Browser tests cover what only pixels show.** They read the screenshot itself: colours, edges, whether a friend can be seen. Look at every screenshot a change produces: a passing test is not a good-looking frame.
- **A shader is checked in a browser.** A shader that does not compile still passes the typecheck and every unit test.
- **No test reaches the network.** Tests of data code use small files written for the test, never a live source. Every browser test sets `?weather=`, which asks for nothing, or answers the weather call itself.
- **A limit is tested as the number it is.**
- **A bug fix starts with a test that fails,** and that test stays.

| Change | Must include |
|---|---|
| The camera or the pixel pipeline | The browser tests passing, and screenshots before and after |
| More geometry, agents or render passes | The frame rate before and after, on the same machine |
| A user-facing string | Its entry in `src/ui/strings.ts`, shown through `t()` |
| The map format | `src/map/schema.ts`, its test, and the scripts in `scripts/` changed together, and `data/` fetched again |
| A new data source | Its licence and attribution in `docs/data.md`, its credit on screen if it asks for one, and a small sample for tests |
| Code adapted from another project | Its licence checked, and its notice in `NOTICE` |
| A new decoration rule | A test from the tags to the props it places |

## Conventions

### Git workflow

- **Branch from `dev`, and open the pull request into `dev`.** `dev` goes to `main` only for a release. Never open a pull request into `main` for ordinary work.
- Branches are `feature/…`, `fix/…`, `test/…`, `chore/…` or `docs/…` plus a short kebab-case description. Bot branches keep the names the bot gives them.
- Commits are bare conventional commits, a type prefix and no scope: `feat: …`, `fix: …`, `chore: …`, `test: …`, `docs: …`.
- The check runs on every pull request, and again after a merge on `dev` and on `main`.

### Writing style

Code comments, commit messages, pull request titles and summaries, branch names and issue text must make sense on their own:

- **Never reference phase, milestone or step numbers.**
- **Never reference a document path** as a substitute for explanation.
- Describe every change by **what it does and why**, in its own words.

### Code comments

- Only the most essential comments: omit anything the code already says.
- At most two lines, self-contained, saying why rather than what.
- `/** */` doc comments go on exported declarations whose name and types do not say everything: one sentence, ending in a period, directly over what it describes.
- TODOs read `// TODO: <issue link> - <what to do>`, name no person, and state a concrete trigger or date.

### TypeScript

Follows the [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html); where it conflicts with the rules here, these win. When in doubt, match the code around you.

- **Layout:** ESLint and Prettier are configured at the root, and their output wins. No semicolons, double quotes, lines up to 140 characters.
- **Imports:** named exports only. Type-only imports use `import type` or an inline `type`. Node built-ins use the `node:` prefix. three.js is imported whole, as `import * as THREE from "three"`.
- **Types:** `strict` and `noUncheckedIndexedAccess` stay on. No `any`: take `unknown` and narrow it. Never `@ts-ignore` or `@ts-expect-error`. Avoid non-null assertions.
- **Boundaries:** data that crosses a boundary (a data file, a URL parameter, later the network) is validated with a zod schema on the way in.
- **Declarations:** `const` by default, never `var`. String-literal unions, not `enum`. Interfaces for object shapes, `type` for unions and aliases. No mutable module-level state. `===` and `!==`.
- **Errors:** throw `Error` or a subclass whose name ends in `Error`. Never swallow an error: an empty `catch` is allowed only at a deliberate isolation boundary, with a comment saying why.
- **Promises:** every promise is awaited, returned, or deliberately discarded with `void`, and a discarded promise handles its own rejection.
- **Simplicity:** small functions and plain data. Add no abstraction, option or configurability until something needs it.
- **Naming:** `lowerCamelCase` for values and functions, `UpperCamelCase` for types, `CONSTANT_CASE` for module-level constants. Acronyms are words (`GeoJson`). Names are descriptive, unabbreviated, and carry their unit when they have one (`heightMeters`, `timeMs`). Files are `lowerCamelCase.ts`.
- **Strings:** template literals, never `+`. Every string a user can see goes through `t()`, with `{placeholders}` for values.
- **Console:** no `console.log` in `src/`. `console.warn` and `console.error` only report a developer's mistake.
- **Messages:** one for a user says what happened and what to do next. One for a developer states the actual condition with recognisable values: `` `${key} = ${value} is outside [${lower}, ${upper}]` ``.

### three.js and the frame budget

- Nothing allocates in the frame loop: vectors, matrices and arrays are made once and reused.
- Many copies of a thing are one `InstancedMesh`, or one merged geometry per chunk of the map, never a mesh each.
- What is created is disposed of when it is replaced: geometries, materials, textures, render targets.
- Every art pixel covers a whole number of device pixels, and nothing filters the scaled-up image.
- A shader that compares depths reads the plane image, each pixel's depth on its own face's plane. The GPU's depth says only what is in front: its last bit changes as the camera moves a pixel, which flickers whatever sits on a threshold.

### Bug fixes and review findings

- State the root cause in one sentence before writing any code. If the finding's premise is wrong, say so and change nothing.
- Fix at the owning layer (the seam, the shared helper, the boundary), never per call site, and fix other occurrences of the same pattern in the same change.
- Never make the reported instance pass with special-case guards, hardcoded values, `any`-casts, swallowed errors, or weakened or disabled tests.
- A fix that does not touch the file where the defect originates needs an explicit justification.

## The pages in `docs/`

They go deeper than this file. Read one when a change needs detail this file lacks, and keep it true in the same change.

- `docs/brief.md`: the product brief, as the owner wrote it.
- `docs/art-direction.md`: the reference art and sites, what Huggle takes from each and what it avoids, the palette, the scale of people and buildings.
- `docs/roadmap.md`: the build plan, each step with the check that says it is done, and the questions still open.
- `docs/data.md`: the data sources, their licences, which endpoints work, and the map format.

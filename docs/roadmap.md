# Roadmap

The build plan for the web prototype. Each step lists what is built and the check that says it is done. At the end of each step, the owner sees screenshots and how to run it. Nothing counts as working until it has been run and shown.

This page may name steps by number; code comments, commits and pull requests never do.

## Where it stands

| Step | State |
|---|---|
| 0. Foundations | Done 2026-12-08 |
| 1. Pixel renderer on real blocks | Done 2026-12-08 |
| 2. Warmth | Done 2026-12-08 |
| 3. Life layer | Next |
| 4. Zoom levels | |
| 5. Friends and the huggle | |
| 6. Time of day and weather | |
| 7. Couples and trust (proposed) | Waiting on the owner |

## 0. Foundations (done)

Built: the project's tooling (pnpm, Vite, TypeScript, ESLint, Prettier, Vitest, Playwright, CI); the layer rules and the test that pins them; the seams (clock, frame loop, seeded random); the projection around Washington Square Arch; the map format; the pipeline that draws small and scales up in whole pixels; a stand-in scene; the overlay with the map credit; all user-facing text behind `t()`, with the banned-word test.

Checked: `pnpm check` passes. `pnpm e2e` finds the sky exactly the palette's sky, and every colour change along a row on a 6-device-pixel boundary (3 CSS pixels at 2× density).

## 1. Pixel renderer on real blocks (done)

- Fetch the test area once and keep it in `data/`, validated by the map format: buildings, heights, roads, parks and shops from OpenStreetMap; footprints, heights and trees from NYC Open Data.
- Turn the data into meshes in a Web Worker: buildings squashed, roads, sidewalks, the park.
- Toon lighting in 3–4 steps toward shadow purple; outlines from depth and normals.
- The camera snaps to the art-pixel grid, with the leftover fraction applied when scaling up, so panning is smooth and stable. Pan, pinch and wheel zoom, 90° turns.
- Tune the street scale (see "Scale" in `docs/art-direction.md`) and the pixel size on a phone.

Checks: screenshots wide and close; a shimmer test that pans in fractions of a pixel for 120 frames and finds still scenery unchanged, pixel for pixel; the frame rate over 10 s in Chrome; unit tests of the data cleaning; a local-network address for the owner's phone.

Built: `pnpm map:fetch` writes 832 buildings, 215 roads and paths, 210 parks, plazas and water, 1,319 street trees and 1,083 places; the worker turns them into 34,213 triangles. Outlines darken the near side of a depth step and light the convex side of a crease. Street zoom is 0.15 m per art pixel, three CSS pixels to the art pixel; a screen narrower than 600 CSS pixels gets two, and a street zoom wide enough to show 40 m across.

Checked on an Apple M5 Pro in Chrome: 59.6 fps panning at street zoom and 59.8 fps with the whole map in view, over 10 s each, with one frame over 20 ms in each; 0 pixels changed in 120 frames of panning a third of an art pixel at a time, a test that fails at its first frame when snapping is turned off; colour edges on the art grid, the lit ground in the palette's exact colours, and no grey or black pixel.

Changed from the plan:

- No stand-in generator. Every source answered, and the fetched file is kept in the repository, so nothing needs a made-up city.
- No dither. Every face is one flat colour, so there is no gradient to dither; it waits for the sky and the night.
- Buildings are not yet pulled back from the street. Roads are drawn at widths chosen per class, which already reads as wide; pulling back waits for the facades, which decide where the sidewalk ends.
- Trees and places are fetched but not drawn: they are the decorations of the next step.

## 2. Warmth (done)

- Facades per building from a seeded choice: brownstone, walk-up, cast iron, modern. Age and height from NYC Open Data help choose. Windows, doors, cornices, flower boxes, AC units, fire escapes.
- Shopfronts with oversized readable signs and awnings, from decoration rules on OpenStreetMap tags (bakery, café, florist, park and more).
- NYC props: water towers, stoops, subway globes, hot dog carts, benches, lamps, hydrants. Lived-in roofs.
- Street trees at their real positions. The first Washington Square Arch.

Checks: screenshots beside the references; a test per decoration rule from tags to props; an automatic palette check (no pure grey or black, and the darkest pixels lean purple); the frame rate again.

Built: the decoration rules turn the map's shapes and tags into a plan, which the worker meshes in chunks 100 m across.

- Buildings are pulled back 4 m from the street, each corner moved to where its two moved edges meet; a shop on the map still finds the building it stands in.
- Each building takes a facade style from its age and height, with a seeded roll so neighbours of the same age differ: brownstones with stoops, brick walk-ups with fire escapes, cast-iron fronts, modern glass. Walls seen from the street get windows with sills, flower boxes, AC units and a cornice; a wall hidden by its neighbour gets nothing.
- 51 shopfront rules read `shop`, `amenity` and `cuisine` and give a sign word, awning colours and things on the sidewalk: café tables, sandwich boards, flower buckets, a fruit stand. Signs are drawn in a 3 × 5 pixel font, and their words are user-facing text in `strings.ts`.
- Subway entrances, lamps, hydrants, benches, waste baskets, drinking fountains and picnic tables stand where the map puts them; lamps and hydrants are added along the curbs where it has none. Three hot dog carts stand at the park's gates.
- Roofs carry water towers, stair bulkheads, chimneys, vents and gardens. Street trees stand at their recorded positions, sized by trunk. The arch is stone and trim with its opening.
- Drivable streets are painted where they meet: zebra crosswalks on every way out of a junction, a step past the edge of the street they cross, and a dashed yellow centre line between them. Service alleys, footways and pedestrian streets get none. Nearly every street here is one-way, which in New York has no yellow line; it is painted anyway, because it reads as a street at a glance.

On the real map: 6,268 walls, 302 signs, 196 water towers, 1,319 trees, 20,282 props and 3,097 patches of road paint in all, none of it off the asphalt, meshed into 1,689,379 triangles in 72 chunks in about 0.8 s under Node.

Checked on an Apple M5 Pro in Chrome: 59.9 fps panning at street zoom and 59.9 fps with the whole map in view, over 10 s each; 0 pixels changed in 120 frames of panning; no neutral pixel in any view, and in each, the darkest 2% of pixels have more blue than red or green. A unit test per decoration rule, from tags to the props it places. Screenshots beside the three references.

Changed from the plan:

- The camera turned from 45° to 16° yaw. Manhattan's grid runs about 29° off north, so 45° looked almost along the cross streets and hid one set of walls; 16° looks down the grid's diagonal.
- Panning shimmered once there were small things to draw. The camera's distance along its view is now fixed, so depths stay the same to the last bit, and the vertex shader puts every corner on a sixteenth-of-a-pixel grid set by the camera's rotation alone. The margin drawn around the screen grew to two art pixels.
- The crease highlight lifts each surface in its own hue: lifting toward cream turned blue glass grey.
- The ground is sand and the road a warm asphalt, instead of the brief's lilac and violet, at the owner's request: with roofs mixed from the lilac, the whole city read purple. Shadows and outlines still lean purple.
- Vertex data is dropped from memory once it is on the GPU, and a box flat against a wall skips its back face.
- Open: about 1.7 million triangles and 180 MB of vertex data is fine on the laptop, but not yet measured on a phone. A smaller vertex format, or windows left out when zoomed far, would cut it.
- Open: on the densest streets, the near row of buildings hides the street at street zoom, and the near side's shopfronts face away from the camera.

## 3. Life layer

- Road and sidewalk networks, with traffic lights.
- Pedestrians who walk, wait at crossings, go in and out of shops, sit on benches and walk dogs. Cars, taxis and buses that stop at red.
- Pigeons, steam, flags, laundry, a cat on a stoop; a plane or a balloon crossing the sky.
- How busy it is follows the hour. Only what is on screen, plus a margin, is simulated.

Checks: screenshots and a short frame sequence; simulation tests (cars stop at red and keep to roads); a count showing nothing off screen is simulated; the frame rate with a full crowd.

## 4. Zoom levels

- Neighbourhood: chunky blocks, landmarks, small cars.
- City: a storybook landscape of borough islands, hills, sparkling rivers, boats and clouds.
- Clouds part as you zoom in; levels dissolve into each other pixel by pixel.

Checks: screenshots at each level and between levels; the frame rate while zooming.

## 5. Friends and the huggle

- Six to eight made-up friends with simulated days. Avatars built from parts (hair, outfit, colours, one accessory), in the proportions of the character reference.
- Activities that fit the place: Zzz at home, coffee at a café, walking, the subway, driving.
- Drawn above buildings, glowing where hidden, with a name and battery bubble on a pin and a dashed line to the spot. A different look at each zoom.
- A friends tray that flies the camera to a friend. Arrows at the screen's edge for friends off screen are a suggestion, not yet agreed.
- The huggle: hearts and a hug, vibration where the browser allows. Friends who are together stand side by side and hug.

Checks: screenshots; a timed test that taps each friend in the tray from far away and finds them on screen, visible or glowing, within 2 s; a test that a hidden friend glows; the banned-word test over every new string.

## 6. Time of day and weather

- The sun follows the New York clock: golden mornings, golden hour, dusk, night. Lit windows, street lamps, headlights.
- Rain and snow from real New York weather, with a manual override.

Checks: a grid of screenshots, three zoom levels by four times of day by clear, rain and snow; the frame rate with weather on.

## 7. Couples and trust (proposed)

Not in the brief's list of steps, though the brief asks for all of it: couples mode (a shared home, "arrived safely" notes, a "thinking of you" heart, a distance line), favourite places, the privacy controls (ghost mode, freeze, approximate sharing, removing a friend, the opt-in flow) and an avatar editor.

Checks: screenshots of each flow; the banned-word test.

## Done means

60 fps in a laptop browser and smooth on a mid-range phone browser at street zoom; no shimmer when panning; any friend found within 2 seconds; screenshots at every zoom level, by day and by night.

## Open questions

Asked of the owner on 2026-12-08 and not yet answered. Until they are, the work goes ahead on the default given.

| Question | Default meanwhile |
|---|---|
| Which phone is "mid-range", and is it an iPhone or an Android? | Frame rate measured on the laptop; a local-network address for the owner to try on a phone |
| Is step 7 part of this prototype? | Not started until the owner says |
| Is the test area right: about 0.75 × 0.65 km, from `-74.0035, 40.7280` to `-73.9945, 40.7340`? It holds the park, the NYU blocks to University Place, and the West Village to Seventh Avenue South. | That area |
| Should it reach west to the Hudson River Park piers, for water and boats at street zoom? | No |
| Outside the test area, what does zooming in show? | The storybook view only: the clouds do not part there |
| May real New York weather come from the National Weather Service (free, no key, sent only New York's coordinates)? | Weather set by hand |
| Which licence, if any, does the code take? | None: all rights reserved |

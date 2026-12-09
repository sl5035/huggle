# Roadmap

The build plan for the web prototype. Each step lists what is built and the check that says it is done. At the end of each step, the owner sees screenshots and how to run it. Nothing counts as working until it has been run and shown.

This page may name steps by number; code comments, commits and pull requests never do.

## Where it stands

| Step | State |
|---|---|
| 0. Foundations | Done 2026-12-08 |
| 1. Pixel renderer on real blocks | Done 2026-12-08 |
| 2. Warmth | Done 2026-12-08 |
| 3. Life layer | Done 2026-12-08 |
| The world from global data | Three-place trial done 2026-12-08; a map that streams in tiles is next |
| A livelier city, most of all at night | Built 2026-12-09, at the owner's request, ahead of the streaming map |
| 4. Zoom levels | After the streaming map |
| 5. Friends and the huggle | |
| 6. Time of day and weather | Built, ahead of steps 4 and 5 at the owner's request |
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

Then the shops' own names, as the owner asked on 2026-12-08:

- A shop's sign carries its name from the map, in the same 3 × 5 font, which gained digits and `& ' . , - / ! :`. Accents are dropped, and Œ becomes OE. A name too long for one line breaks at a space into two, choosing the split that leaves the narrower board. STREET, AVENUE, COMPANY and AND are shortened only when the full name does not fit.
- A letter's pixel is 0.17 m to 0.3 m. A shop whose name needs more room takes a wider front, up to 9 m, from the free wall on either side. A two-line name gets a taller board on a ground floor 5 m tall instead of 4.4 m, with the door at the same height. A name that still does not fit, that the font cannot draw, or that holds a word Huggle never shows keeps its kind's word.
- Names are map data, not text in `strings.ts`, so the words the strings test bans are shared with the decoration rules, which drop such a name.

On the real map: 218 of the 302 signs carry the shop's name, 112 of them on two lines, and 80 of the 106 within 300 m of the arch. The letters add 17,430 triangles to 1,712,547.

Open: at street zoom a letter's pixel is under one art pixel across, because the walls stand about 45° to the view, so names on walls seen edge-on read only from one step of zoom in. A pixel of at least 0.21 m left 43 fewer shops their names, and those names still did not read. The shops near the park take their real colours and sign layouts from street photos next.

## 3. Life layer (done)

- Road and sidewalk networks, with traffic lights.
- Pedestrians who walk, wait at crossings, go in and out of shops, sit on benches and walk dogs. Cars, taxis and buses that stop at red.
- Pigeons, steam, flags, laundry, a cat on a stoop; a plane or a balloon crossing the sky.
- How busy it is follows the hour. Only what is on screen, plus a margin, is simulated.

Checks: screenshots and a short frame sequence; simulation tests (cars stop at red and keep to roads); a count showing nothing off screen is simulated; the frame rate with a full crowd.

Built: the decoration rules turn the streets into a network, and a town simulates it near the view.

- Every drivable street gets a lane each way it runs, with turns through each junction into every lane of each way out. Junctions where three or more arms meet get lights: two groups of arms take turns, 20 s green, 3 s amber and 2 s all red, each junction starting its cycle at its own point. Sidewalks run 1.8 m beyond the curbs, joined at the corners by crosswalks, and a park path that stops short of a sidewalk joins it.
- On the real map: 67 junctions with 118 sets of lights, 347 lanes, 1,137 turns, 17 km of sidewalk and 3 km of park paths, 230 crossings, 1,243 doors, 458 benches.
- People walk at their own pace, follow the one ahead rather than walk through them, wait at the curb and cross only while the cars have red with time to spare. Some step into a shop or a house and come out again later, some sit on a bench, and some walk a dog.
- Cars, taxis and buses keep to their lanes and keep their distance (an intelligent driver model), stop at red and at amber when they can, wait at the line while the junction or the lane beyond is full, and take turns with crossing traffic in the junction. A car stuck out of view for a minute leaves.
- Pigeons peck in the park and take off together, steam rises from roof vents and the street, flags and laundry stir, cats sit on stoops, a balloon drifts over the arch and planes cross high above. The lights show red, amber and green.
- How busy the streets are follows the hour and the day in New York. A weekday runs from an eighth of the rush at 5 am to all of it at 8:30 am and 5:30 pm; a weekend sleeps in, is busiest at 3 pm when the park fills, and stays out later. `?hour=` and `?date=` fix the moment, and `?still` holds every walker and car where it starts.
- Only the ground in view, plus 25 m, is alive: the streets are cut into pieces of at most 25 m, and a piece fills with people and cars when it comes near the view. Newcomers arrive in the margin, out of view, or from a door in view. Everything is drawn as one instanced mesh of boxes that swing, and nothing in the frame loop allocates.

Checked on an Apple M5 Pro in Chrome: the frame rate panning for 10 s was 59.9 fps at street zoom and 59.6 fps at the farthest before the town, and 59.7 and 59.6 to 59.8 fps with it, with 900 people (the most there may be) and 270 to 300 cars at the farthest zoom. Updating the town takes about 0.13 ms a frame at street zoom and 0.5 ms at the farthest. At street zoom 194 people and 17 cars are alive, and after each of three drags and at the farthest zoom, none is outside the view and its margin. Eight frames 400 ms apart each differ from the one before, and held still, every frame is the same. Unit tests: cars stop at red, keep to the road and their distance, and never share a junction with a crossing car; cars in view wait less than two cycles of the lights; people cross only on red, stay off the road, never walk through each other, and use shops and benches; the town wakes only near the view, follows the hour, and draws the same from the same seed.

Changed from the plan:

- People cross on the cars' red: there are no walk signals to draw yet.
- The check that the darkest pixels lean purple now reads the map alone, at `?empty`: people's brown hair, deeper skin and red shirts are colours, not shadows, and filled the darkest 2% at the closest zoom. The no-grey check still reads every view with its people.
- Silver hair leans lavender: a near-white mixed toward sky turned grey.

Open:

- The lights are about two art pixels at street zoom, easy to miss.
- At the farthest zoom the whole map is alive and some avenues queue for a while; cars stuck out of view leave after a minute.

## The world from global data

The owner decided on 2026-12-08 that Huggle must reach every city, a whole map of the world like Google's but in 3D pixel art, and that well-mapped cities may look rich while thinly mapped ones look plainer, filled in by rules. Google's photorealistic 3D tiles are ruled out: their terms forbid anything derived from them, by hand or by machine, and any use offline. So the world comes from open data that covers it: OpenStreetMap, and Overture Maps' buildings and businesses, which add outlines traced from satellite images, heights and businesses where OpenStreetMap has none. New York's own data, and later street photos, stay regional extras laid over it.

The order: a trial of three places from global data alone; then a map that streams in tiles as the camera moves, so any place can be opened; then the zoom levels.

Built for the trial:

- `pnpm place:fetch <place>` builds a place from the OpenStreetMap API and Overture's public files into `data/<place>.geojson`. Overture gives heights where OpenStreetMap has none; a height no source measured is estimated from the measured buildings around it, or from the building's kind and footprint. Overture's businesses fill in where OpenStreetMap has none, if Overture is sure of them and they have a shopfront. Each file credits exactly the sources it holds, and a source whose licence has not been checked stops the script.
- A sign takes the shop's English name when the font cannot draw its own.
- `?place=` picks the map: `washington-square`, the default, from New York's own data; `west-village`, the same blocks from global data alone; `shimokitazawa` in Tokyo; `yaba` in Lagos. Each place has its own origin, time zone and sun. The weather is read only where the National Weather Service has a station, so elsewhere it stays clear unless `?weather=` sets it. A place from global data credits "© OpenStreetMap contributors, Overture Maps Foundation".
- Fixed on the way: the middle of a footprint was worked out from sums of raw longitudes, which lost precision: 8 m off in New York and up to 44 m in Tokyo. `washington-square.geojson` was fetched before the fix and is not yet fetched again.

Checked on an Apple M5 Pro in Chrome, on mains power: over two runs, panning for 10 s ran at 59.9 fps at street zoom in the West Village from global data, 59.9 to 60.0 in Shimokitazawa at street zoom and at the farthest, and 60.0 in Yaba; Washington Square ran at 59.9 to 60.0 at street zoom and at the farthest. No run dropped more than one frame. No view of the three places has a grey pixel, and in each the darkest 2% of the map alone lean purple. Lit ground fills at least 15% of the street view in the West Village and Yaba, and 3% in Shimokitazawa.

What the trial showed:

- **The West Village from global data is nearly the map made with New York's own.** OpenStreetMap has a height for almost every building and maps 467 street trees, against 1,319 in the city's records. Overture adds 716 businesses OpenStreetMap lacks.
- **Shimokitazawa is mapped in depth but drawn too close.** Its 1,994 buildings and 1,844 places are twice the West Village's, yet only 296 heights were measured: the rest are estimated. Its lanes are 4 to 6 m between fronts of three storeys, so at street zoom the roofs covered all but 5% of the ground, and a friend in a lane would have been found only by the glow. Fixed next, as below. Of 1,773 shops, 559 have a name in Latin letters and 233 an English one; the rest show their kind's word.
- **Yaba is mapped thinly.** 72 roads, no trees, and 14 businesses with a shopfront: most of the 72 that Overture is sure of are schools, churches, offices and services, which have none. Almost every height is estimated. It reads as a town of streets and blocks, plainer than the others.
- **Everywhere looks like New York.** The facades, roofs and props are New York's: brownstones, brick walk-ups with fire escapes, water towers.

Then the narrow lanes, as the owner asked on 2026-12-08. A wall counted as a front whenever a street lay within reach in front of it, even past a neighbour, so Tokyo's houses, standing a metre apart rather than sharing walls, were to stand back on three or four sides; that cost over half their floor, so they stood back on none, and only 233 of Shimokitazawa's 1,994 buildings did. Now a wall is a front only when, walking straight out of its middle, the street comes before any building, and a building that cannot stand back 4 m and keep half its floor stands back 3, 2 or 1. In Shimokitazawa 1,581 buildings stand back, and lit ground fills over 15% of the street and neighbourhood views, as elsewhere, so no rule to widen lanes further or lower their buildings was needed. In Washington Square 762 of 831 stand back, against 703, which opens a few corners onto their cross streets. Panning for 10 s ran at 59.9 to 60.0 fps in every place.

Then regional styles, as the owner asked on 2026-12-08. Each place names its region, and the decoration rules build in that region's style: Japan's houses, flats and shop buildings, with pitched roofs, balconies, vertical signs, utility poles strung with wires, drink machines and traffic on the left; West Africa's bungalows and storey buildings in pastel walls, under tin roofs, with window grilles, water tanks, satellite dishes and kiosks. In Shimokitazawa 894 of 1,994 roofs are pitched, 335 utility poles carry 140 spans of wire, and 173 pairs of drink machines stand against walls; in Yaba 770 of 1,105 roofs are pitched and 143 kiosks stand at the curbs. New York's plans are the same, byte for byte, as before. Panning for 10 s ran at 59.9 to 60.0 fps in every place.

Open: signs for schools, churches, offices and services; shop colours without street photos; whether the estimated heights in Shimokitazawa and Yaba, about three storeys at the median, are too tall.

## A livelier city, most of all at night

The owner found the city lifeless and dull on 2026-12-08, and soulless after dark, beside two crowded illustrated cities and three pixel cities at night, which `docs/art-direction.md` describes. Set beside them, Huggle's frames differed in four ways: its roofs were bare lids; its people only passed, and nobody stayed anywhere; its streets were thinly peopled; and its night was the day's picture tinted blue, with windows in one yellow and no light falling on anything.

Built:

- **Roofs in use.** A flat roof lies sunk behind a parapet in its walls' colour, in tar, clay, silver paint or moss, and carries skylights, solar panels, sun loungers and gardens beside the water towers. Three in ten of the roofs with room have a deck: boards, a table, people, and a string of bulbs. A large roof is furnished again for every 200 m² of it, ten times at most, and still has one water tower: the 132 roofs of over 250 m² are half the flat roof of the real map, and each had one small set of furniture in a corner.
- **People who stay.** Two sit at every café table and picnic bench, on the blankets spread over the lawns of the big parks and on the sun loungers; people stand about on the roof decks and in the roof gardens, someone minds every kiosk and cart, and twos, threes and fours talk round a lamp on every plaza. The fountain plays. They come out as the streets fill, all of them once the streets are four fifths as busy as the rush. A light rain or a steady snow sends every one of them indoors, where it only thins the walkers.
- **Fuller streets.** At the rush there is a walker for every 4 m of sidewalk in place of every 6, and a car for every 16 m of lane in place of every 22: over nine street views of the real map, 1,564 walkers and 254 cars where there were 1,043 and 192. The most there may be at once is as before, 900 walkers and 300 cars, which the whole map in view already reached, so the far view gains its people from those who stay. A frame has room for 6,000 figures in 60,000 boxes, up from 2,400 in 32,000; the fullest, the West Village at a dry rush hour, draws 4,159 in 42,951.
- **A night that is lit.** Each colour falls back to 13% of its light in the night sky's blue, where it kept 30%, under a moon opposite the sun that still gives a wall a lit side, and leaves and lawns keep four fifths of their hue, so a park at night is dark green. Windows light up one by one and burn in five lights: of every twenty, eleven the window glow, four amber, three cream, one rose and one a television that flickers. Where people eat, drink and go out, a shop burns neon in its kind's colour; the rest light their signs plainly, or from within.
- **Pools of light.** Every street lamp, shop window, doorway, roof deck, café table, stall, drink machine, subway globe, headlight, tail light and signal lights what is near it, and so do floodlights on the arch and the fountain's water. By a light a surface shows its own daytime colour, tinted as far as the light is coloured, in three hard steps. Where lights overlap the strongest alone shows, so pools join without a brighter seam. Lamps and neon glow one art pixel past their edge.
- **How it is drawn.** The toon material writes each pixel's colour by lamplight to a third image. Each light is a rectangle over the pixels it reaches, nine numbers a light, drawn instanced into an image of the lights alone, which keeps the strongest at each pixel; the composite reads both. The lights that move, headlights, tail lights and signals, are written each frame, up to 1,024 of them.

On the real map: 2,623 lights, of them 1,182 over doors, 509 street lamps, 301 shop windows, 243 neon and 220 strings of bulbs, one over each roof deck; all 301 signs lit, 195 in their letters and 106 as boards lit from within, 243 of them under a neon tube; 1,562 people who stay, 420 of them sitting, at 62 café tables, 29 picnic benches and 29 blankets, on 220 roof decks and 90 pairs of sun loungers and in 107 roof gardens; 768 skylights and 147 solar panels. The West Village from global data has 3,142 lights and 1,685 people who stay, Shimokitazawa 4,584, 1,067 of them neon, and 1,013, and Yaba 1,840 and 653. The real map is 1,803,529 triangles, where it was 1,712,547.

Fixed on the way:

- **Panning flickered again.** By day one art pixel of outline came and went; at night six to thirty pixels changed a step of lamplight on nearly every frame. The cause was not the camera: the depth the GPU works out between a triangle's corners changes in its last bit, at about a quarter of the pixels, each time the camera moves a whole pixel, which tips an outline or a step of light that sits on its threshold. The GPU's depth still decides what is in front. For outlines and lights, the toon material now writes to a fourth image each pixel's depth on its own face's plane, worked out from the plane alone and counted in whole pixels, which is the same in every frame.
- **Outlines in lamplight were grey.** A lamplit surface is bright and warm and its outline leaned toward the night's dark blue, its opposite, so the two cancelled: 174 art pixels at the arch at half past ten, and more in Shimokitazawa. A silhouette is now drawn on the surface as the night left it, so an outline is the same deep blue in a pool of light as outside it.
- **The fountain's drops hung dark over its lit water.** They were puffs of steam, and the light over the jet reached only their tops. The water has a colour of its own now, sky toward cream, which shines after dark as a lamp does.
- **A triangle's stored normal is pinned to its plane** by a unit test over every triangle of all four maps, since the depth above is worked out from it.

Checked on an Apple M5 Pro in Chrome, on mains power:

- **The night.** At half past ten, lamps, windows and neon lift 13% to 64% of each of seven views above anything the moon lights, the least in Yaba and the most at the fountain, and none has a grey or black pixel; before the outlines were fixed, each of the six tried held between 10 and 226 grey colours. With nobody about, 55% of the park is lamplit, and eight flat colours cover 30% of the view, as hard steps do and a smooth fade would not. Neon's colours fill 0.24% of the shopping street at night and 0.02% by day. The fountain's drops cover 173 art pixels in their own colour, and none without the fix.
- **Panning.** Over 120 frames, no pixel of the map changes by day or after dark.
- **The frame rate.** Panning for 10 s, over three runs of twelve cases, by day and after dark, at street zoom and at the farthest, in every place and in rain and snow: 59.7 to 60.0 fps, with at most two frames over 20.7 ms in a case; the same twelve ran at 59.7 to 60.0 before the change. With the display's cap lifted, a frame at street zoom takes 1.55 to 1.60 ms, as it did. With the whole map in view it takes 2.0 to 2.4 ms where it took 1.3 to 1.6, and the difference is the crowd, written box by box each frame: about twice the boxes.

Decided on the way:

- The browser test of the day's light counted lit windows by the window glow alone; it counts all five lights. It asked the golden hour to warm the frame's mean by five steps of red over blue and now asks three: the roofs painted silver are blue, which gold leaves alone, and a clay roof is redder than gold to begin with. On the same street the walls and the road are gilded as before.
- Nobody sits out in the rain. At first rain thinned those who sit and stand about as it thins walkers, which left picnics on wet lawns.
- Marking a triangle's first corner as the one its flat values come from, which WebGL offers as an extension, was tried against the flicker and left out: it changed nothing that could be measured.

Open:

- What the crowded cities have and this has not: a queue outside a shop, cyclists, scooters and lorries, a band on a roof, a pool or a court on one.
- The fountain is twenty drops, one after another, not a jet with a ring of smaller ones round it.
- A picnic blanket stays out on the lawn in the rain after its people have gone indoors.
- Yaba's yards are dark away from its doors and lamps: its night view is the least lit of the seven.
- With the whole map in view a frame costs half as much again, and those who stay are written again each frame though they hardly move. A phone has not been measured. What is drawn that far out is for the zoom levels to settle.
- The frame-rate test starts as the view arrives, so it counts the frame or two in which the rest of the map is first handed to the GPU: about 100 MB when the whole of it comes into view, as before this change.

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

Built so far, the time of day:

- The light comes from where the sun stands over Washington Square at the moment, worked out from the date and time, so sunrise and sunset move through the year. It is drawn at least 38° up, so the ground stays lit by day; at 1 pm in June it comes from almost where the fixed sun did.
- As the sun drops below 14°, the faces it lights turn gold, as far as their red outweighs their blue: gold on blue metal or glass turned it grey. From sunset to 8° below the horizon, night falls, and the sky turns from blue through a sunset pink to a night blue. How night colours the city changed later, as told below.
- After dark, lamps, lit letters, signal lamps, headlights and tail lights shine in their own colour, shop windows glow, and the windows above light up one at a time to a share that follows the hour: three quarters in the evening, under a fifth at 3 am.
- Silhouettes lean 85% toward shadow purple instead of 70%: green, purple's opposite, was outlined in near-grey, and gilded leaves tipped it over.
- `?hour=` and `?date=` fix the moment for the light as for the streets.

Checked on an Apple M5 Pro in Chrome: the sun rises, sets and stands at midday where New York's almanac puts it, in June and December, to within half a degree. On MacDougal Street, golden hour is warmer than noon, 10:30 pm is under three quarters as light and leans purple, with lit windows and lamps on over 3% of the picture, and 4:30 am has fewer than half as many; no view has a grey pixel, and in each the darkest 2% lean purple. At 1 pm in June the views change by 3% to 10% of their pixels, outlines mostly, and 20% at the farthest zoom, where trees are mostly outline. Panning for 10 s ran at 59.9 fps at street zoom and at the farthest, against 59.6 and 59.8 before.

Then the weather, from New York's own, as the owner chose on 2026-12-08:

- The app asks the National Weather Service for the latest observations at its Downtown Manhattan station, 3 km south of the arch, when it opens and every 10 minutes after. It reads the newest that reports anything, if it is under three hours old, as cloud, rain, snow and fog from 0 to 1: the station's cloud layers, what it says is falling and how hard, and how far it can see. An answer it cannot read is reported in the console and changes nothing; a call that fails changes nothing either, so the weather stays clear until a reading arrives, and a change rolls in over a few seconds. The request carries nothing about the person using it, though the service, like any server, sees the address it comes from.
- `?weather=clear`, `cloudy`, `rain`, `snow` or `fog` sets the weather by hand and asks for nothing, which is how every browser test opens.
- Under cloud the steps of light close toward a dim one, the low sun no longer gilds, and the sky turns lavender. Rain falls as slanted streaks of light blue, one art pixel wide and four long, and darkens what faces the sky. Snow drifts down in flakes of one and two pixels and settles on roofs, sidewalks, grass and tree tops, but not on the dark road, which traffic keeps clear. Fog lies thickest in the street and thins toward the roofs. Rain and snow fall on a pattern fixed to the ground, so they pan with the city, and after dark they go half as far into the night as the city, lit by the street: all the way, settled snow hid the falling flakes.
- Steady rain sends nearly two in five of those walking indoors and puts most of the rest under umbrellas in eight colours; light rain sends one in five. Steady snow sends one in five indoors.
- Fog over everything in one colour turned the colours opposite it grey, lavender fog on green grass most of all, so fog lifts each colour mostly toward a pale shade of its own hue, and settled snow keeps a quarter of the hue beneath it: cream snow on blue metal went grey.

Checked on an Apple M5 Pro in Chrome: on MacDougal Street, no weather has a grey pixel, and in each the darkest 2% lean purple. Cloud closes the gap between lit and shaded faces by a fifth and dims the street; rain covers over 1% of the picture; snow falls and lies, lightening the street; fog cuts that gap to two fifths. In rain, fewer people are out and most carry umbrellas. A light rain served by the test itself, with no network, rolls in within seconds from the one address the app asks; a call that fails leaves the frame pixel for pixel as clear, with nothing logged by the app. Unit tests read a real observation of light rain and samples of the service's answers. Panning for 10 s ran at 59.9 fps at street zoom in rain, and at 60.0 and 59.2 fps at the farthest zoom in snow over two runs, the lower with one pause of 117 ms; in clear weather, 59.9 at street zoom and 59.9 to 60.0 at the farthest.

Then a time slider and a bluer night, as the owner asked on 2026-12-08:

- A slider at the top left picks an hour of the day in quarter hours. The light and how busy the streets are change to it at once, and it holds on the day shown until Back to now follows New York's clock again. The weather stays New York's own.
- Night was too purple: everything leaned 80% of the way toward shadow purple, which also flattened the city into one colour. Now each colour keeps its own lightness at full dark, at 30% in linear light, in the night sky's blue, shadow purple a quarter of the way toward water, with a tenth of its own hue, so cream walls stay lighter than brownstone. Outlines turn with everything else. The dark went deeper, to 13%, once lamps lit the ground, as "A livelier city, most of all at night" tells.
- The way from a warm colour to its night blue passes grey: steam went pure grey at dusk, and the road nearly did. So dusk holds each colour at least as far from grey as its day or night colour, whichever is greyer, and warm walls pass through lilac.

Checked on an Apple M5 Pro in Chrome: a unit test turns every tone, in every step of light, through dusk in twentieths, and none comes within six steps of grey; at full dark each is blue, its red less than ten above its green, and darker than by day. On MacDougal Street at 10:30 pm the frame's mean colour went from (127, 105, 127) to (95, 97, 123), and no view has a grey pixel at dusk, at 9 pm or at night, nor at night in rain, snow or fog. Dragged to 10:30 pm, the slider lights the street as night, with the same mean colour as `?hour=22.5`; Back to now draws the afternoon again pixel for pixel. Panning for 10 s ran at 59.7 fps at street zoom and 59.9 in rain, and 59.9 at the farthest zoom clear and in snow.

Open: snow lies only while it falls, as the weather the app reads says nothing of what fell before. Pools of lamplight on the ground, open here at first, came with "A livelier city, most of all at night".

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
| Which licence, if any, does the code take? | None: all rights reserved |

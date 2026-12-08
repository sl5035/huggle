# The brief

The product brief as the owner wrote it on 2026-12-08, kept word for word. Later additions are at the end. Where this page and the code disagree, this page says what Huggle should be; `CLAUDE.md` says how the code gets there.

---

# Project: Huggle, a cozy 3D pixel-art "Find My" for friends and couples

## What I'm building
Huggle is a location-sharing app for close friends and partners, like Apple's Find My or Zenly, but the map is a cute, cozy, living pixel-art city. The goal is to be the cutest and most comforting app in its category. Opening Huggle should feel like peeking into a tiny, warm world where your people are, not like checking a tracker.

Starting city: New York City. First test area: a few blocks around Washington Square Park / West Village (dense, recognizable, lots of shops, trees and a park).

## Your first task
Before writing any code, read everything below and send me:
1. Your understanding of the project in 5–8 bullets
2. Your recommended tech stack, with reasons
3. A phased build plan
4. Any questions you have, and the assumptions you're making
Then wait for my go-ahead. After that, build phase by phase. At the end of each phase, show me screenshots and tell me how to run it. Never say something works without running it and showing the result.

## Art direction
I've attached 3 reference images:
1. Chibi voxel characters (blocky, big heads, simple faces). This is the style for people and friend avatars.
2. A voxel NYC street corner with warm brick, lilac sidewalks, fire escapes, water towers, flower boxes and shop awnings. This is the style and color mood for the street zoom.
3. An isometric pixel-art city packed with people, cars, shops and boats. This is the level of liveliness I want.
Overall feeling: the coziness of Stardew Valley, in 3D.

What makes it cozy (do this):
- Warm, saturated palette. No pure grey. Shadows lean purple, never black. Always a pop of pink or green.
- Constant gentle motion: people walking, cars driving, birds, boats, steam, flags.
- Charm over accuracy: slightly squashed chibi buildings, bigger landmarks, wider streets, bigger signs.
- Little stories on every block: flower boxes, benches, a dog being walked, a cat on a stoop, laundry on a line, café umbrellas.
- Lighting follows the time of day: golden mornings, glowing windows and street lamps at night. Weather is real: rain, snow.

What to avoid: isometric.nyc and tinyworlds are beautiful but feel cold and desolate because they're static, show mostly rooftops, use realistic desaturated colors and flat midday light, have empty streets, and repeat identical generated blocks. Huggle must feel the opposite: alive.

Starting palette (adjust freely):
- Sidewalk lilac #C8B6E2, road #8E8299, brick red #C4553F, warm brick #D9785B, cream #F3E3C3
- Awning green #5FAF6B, accent pink #F29BB5, park green #7CC46A, water #5BB8D9, sky #9ED8F0
- Shadow purple #5B4A7A, window glow #FFD27A

Rendering look: a real 3D scene rendered as pixel art.
- Render at low resolution to a render target, then upscale with nearest-neighbor sampling
- Toon/cel lighting with 3–4 steps, outlines from depth/normals, optional light ordered dither
- Orthographic camera at an isometric-ish angle, snapped to the pixel grid so nothing shimmers while panning
- Camera can pan, pinch-zoom, and rotate in 90° steps (smooth rotation only if you can keep it shimmer-free)

## Zoom levels (semantic zoom)
- Street (zoomed in): full detail like reference images 2 and 3. Shopfronts, windows, signs, people walking, cars, steam from cafés. Friends appear as full chibi characters doing something that fits where they are.
- Neighborhood (middle): chunky simplified blocks, hero landmark models, traffic as small moving cars, fewer pedestrians. Friends appear as small avatars with name bubbles.
- City (zoomed out): the concrete fades into a warm storybook landscape (rolling green hills, sparkling rivers, boroughs like little islands, drifting clouds). Friends appear as soft glowing dots.
- Transitions: clouds drift apart as you zoom in, so dropping into a neighborhood feels like arriving somewhere. Crossfade detail smoothly between levels.

## The life layer
- Pedestrians: made-up NPCs walk the sidewalks, wait at crosswalks, go in and out of shops, sit on benches and walk dogs. They are fictional and never represent real people.
- Vehicles: cars, yellow taxis and buses follow the road graph and stop at lights. Later: real MTA bus and subway positions from GTFS-realtime.
- Ambient details: pigeons, boats on the rivers, steam from street vents and cafés, flags, laundry.
- How busy it is depends on the time of day (busy at lunch, quiet at 3am).
- Performance: only simulate what's on screen plus a margin, with level of detail by zoom.

## Decoration rules from map data
Use OpenStreetMap tags to decorate automatically:
- shop=bakery → striped awning + bread sign; amenity=cafe → umbrellas + outdoor tables
- shop=florist → flower buckets outside; leisure=park → benches, lamps, dogs, picnic blankets
- Street trees from NYC Open Data at their real locations
NYC flavor everywhere: rooftop water towers, fire escapes, brownstone stoops, yellow cabs, hot dog carts, green subway entrance globes.
Hand-made landmark models come later (Washington Square Arch first, then Empire State Building, Brooklyn Bridge, Central Park).

## Friends and couples (the Huggle part)
- Each friend is a customizable chibi voxel avatar (hair, outfit, colors, one accessory) shown where they are, doing an activity that fits the place: sleeping at home with "Zzz", sipping coffee at a café, walking, riding the subway, driving.
- Friends must always be easy to find: drawn above buildings, with a soft glow silhouette when something hides them, plus a name bubble and battery level.
- Signature "huggle": tap a friend to send a huggle. Their avatar gets floating hearts and a hug animation, and their phone gives a gentle haptic. When two friends are physically together, their avatars stand side by side and hug.
- Couples mode: shared "home" spot, "arrived safely" notes, a "thinking of you" heart, and a cute distance line when apart.
- Favorite places: small cozy markers for spots you and your friends share.
- Privacy and trust are non-negotiable: explicit mutual opt-in, ghost mode, freeze location, approximate (neighborhood-level) sharing option, removing a friend is easy, no strangers ever on the map, no ads or selling location data. The app's wording must feel caring, never like tracking ("track," "spy" and "watch" are banned words).

For the prototype, friends are mock data with simulated movement. No real location backend yet.

## Data and licensing
- Use OpenStreetMap (via Overpass) for buildings, heights, roads, sidewalks, parks, water and shops. Show "© OpenStreetMap contributors" attribution (ODbL).
- Use NYC Open Data for street trees and building footprints/heights.
- Do NOT use Google Maps or Google 3D tiles (their terms restrict making new content from them).
- If network access to these sources is blocked, generate a procedural NYC-like block grid that uses the same data format, so real data can drop in later. Cache any fetched data locally as GeoJSON.
- All art must be original. Do not copy Stardew Valley, Nintendo or any reference art. Check the license of any repo before reusing its code (watch out for GPL, AGPL and CC-BY-SA).

## Reference repos (study for ideas, check licenses before reusing)
- github.com/nihey/tinyworlds: OSM → isometric pixel-art city tiles (has NYC)
- github.com/RayNCooper/iso-cities: OSM → pixel-art isometric renderer with color themes
- github.com/cannoneyed/isometric-nyc: the isometric.nyc project (process reference only, built on Google tiles)
- github.com/danieljan-design/noxe-pixel-engine: three.js 3D dioramas rendered as pixel art, time of day and weather
- github.com/dylanebert/texel-splatting: shimmer-free 3D pixel art when the camera moves
- github.com/KodyJKing/hello-threejs: 3D pixel-art shader with outlines and edge highlights
- github.com/sloemo01/diorama: three.js pixel-art diorama kit with animated toy-scale characters
- github.com/louis-e/arnis: real places from OSM rebuilt as blocks
- github.com/lvm/voxfriends: chibi voxel characters
- github.com/danielwh2/sprite-stacking: pixel sprites turned into spinnable fake-3D
- github.com/nosir/obelisk.js: isometric pixel graphics on canvas

## Suggested phases
1. Pixel renderer: a few real blocks around Washington Square Park, extruded buildings, toon lighting, outlines, pixel-snapped camera with pan and zoom.
2. Warmth: palette, facades (windows, doors, awnings), NYC details, trees, decoration rules from OSM tags.
3. Life layer: pedestrians, cars, taxis, birds, steam.
4. Zoom levels: street → neighborhood → storybook landscape, with cloud transitions.
5. Friends: mock friends with avatars, activities, glow when hidden, name bubbles, the huggle interaction.
6. Time of day and weather: golden hour, night with glowing windows, rain, snow.

Done means: 60fps in a laptop browser and smooth on a mid-range phone browser at street zoom; no shimmer when panning; any friend findable within 2 seconds; screenshots at every zoom level, day and night.

## Tech suggestion (push back if you disagree)
Build the prototype on the web: Vite + TypeScript + Three.js with pixel post-processing, instanced meshes for buildings, props and characters, and a Web Worker to process map data. We'll decide the final iOS stack (Unity, Godot, or Swift + Metal) after the prototype teaches us what works.

## Working style
- Ask when unsure, and state your assumptions.
- Build the smallest thing that works, then improve it.
- Show screenshots after each phase.
- Never claim something works without running it and showing the result.

---

## Later additions

- **2026-12-08:** one more reference site, https://sf.isopolis.city/. The three reference images arrived the same day and are kept, out of git, in `reference/`. What Huggle takes from each is in `docs/art-direction.md`.

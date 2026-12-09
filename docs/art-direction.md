# Art direction

Huggle should feel like Stardew Valley's coziness in 3D: warm, saturated, always gently moving, with a little story on every block. This page records what each reference shows, what Huggle takes from it, and what it avoids. The references themselves are in `reference/`, which git ignores: they are other people's work, and nothing in them may be copied, traced or shipped.

## The references

### An isometric pixel-art city (`reference/isometric-pixel-city.png`)

An eBoy-style poster: true 2:1 isometric pixel art, drawn by hand. It sets the **liveliness**.

- **Density.** About 150 people in a phone-sized frame, each about 10 pixels tall, every shirt a different colour. They stand in groups, skateboard, sunbathe, play music on a barge. Cars in candy colours, an ambulance, a van.
- **Signs are the stars.** BOOKS, SOCKS, BELTS, WINERY, APARTMART, CRAB. Each is oversized and readable, and tells you what a building is without a label.
- **Roofs are lived in.** A terrace with a fountain and people on it, potted trees, vents. Huggle's camera sees roofs too, so ours must be as busy.
- **No two neighbours match.** Every building has its own colour, material and shopfront.
- **Flat colour, hard edges.** A one-pixel dark outline, and two tones per surface: lit and shaded.
- **The waterfront is a stage.** Boardwalk, pier, floating platforms, umbrellas, swimmers, boats.

### A voxel NYC street (`reference/voxel-nyc-street.png`)

A watermarked stock render. It sets the **colour mood and the street furniture** for street zoom.

- **Ground.** Lilac sidewalks, grey-violet roads with white dashes and yellow centre lines, and a red brick raised crossing edged in white dashes.
- **Walls.** Brick in several reds (deep red, salmon, buff), a cream cast-iron front with arched windows, white window frames, cornices.
- **The NYC rhythm.** Fire escapes zig-zag down every brick walk-up. Flower boxes with red and pink flowers, window AC units. Water towers with cone caps, chimneys and stair bulkheads on the roofs.
- **Ground floors are their own world.** Shop glass, a sign board above each (MARKET, BAKERY, SODA), striped awnings in green and white or pink and white, a lilac sweet shop, sandwich boards.
- **Street furniture.** Bollards, a sidewalk clock, blue street signs, trash cans, benches, planters with small trees.
- **Light.** Soft daylight and gentle ambient occlusion, no outlines. It is a full-resolution render; at Huggle's low resolution, outlines are what keep shapes readable.
- **What we change.** Its fire escapes, bollards and cans are near black, and its road is a cool grey. Huggle uses deep purple and maroon for those, and sand sidewalks instead of its lilac. Its road becomes a warm asphalt, kept just off grey, with cream crosswalks and a yellow centre line on every street, one-way streets included: charm over the city's own rules.

### Chibi voxel characters (`reference/chibi-voxel-characters.png`)

Max Gogh's characters. They set the **proportions and the face language** for people and friends.

- **Proportions.** The head is a near-cube, more than half the height. The body is about half the head's width, the legs short, the arms one-voxel stubs, the shoes dark.
- **Face.** Two big eyes (white, pupils toward the middle), a one-voxel brow that carries the expression, a nose that sticks out, sometimes pink cheeks or lips.
- **Hair is identity.** A chunky cap with its own silhouette: bun, pigtails with a bow, bob, mohawk, side part, a two-tone checked afro, bald with tufts.
- **Big accessories.** Glasses in bold colours, a cap, a top hat, headphones, an eyepatch, a bow, a moustache, a beard.
- **Outfits** are one or two blocks of colour, a stripe or a tie at most.

### isopolis, San Francisco (https://sf.isopolis.city, screenshots in `reference/`)

Looked at on 2026-12-08. Its own about box says the city was "imagined by Qwen Image Edit 2511, fine-tuned on 3D Google Map renders", inspired by isometric.nyc. The map is a pyramid of pre-rendered image tiles over eight zoom levels. A few sprites move over it (a plane towing a banner, a hot-air balloon), and the side panels hold guided tours, places and a radio.

Ideas Huggle can borrow (nothing copied):

- **A floating label on a pin, with a dashed line down to the exact spot.** It names a place above the buildings and still shows where it is: right for friends and for favourite places.
- **Life in the sky costs little.** A plane towing a banner, a balloon, a flock of pigeons.
- **Pixel interface chrome.** Chunky bordered panels, a pixel font, playful words, a jump-somewhere button, the zoom shown as a level.
- **Sound.** Ambient sound per neighbourhood. This is not in the brief; it is noted as an idea only.

What Huggle avoids:

- **Its source.** Google 3D renders put through an image model: ruled out by the no-Google rule and by the original-art rule.
- **Still streets.** No people or cars at any zoom, mostly roofs, khaki photo-like colours: the coldness the brief warns about.
- **Uneven pixels.** A model painted it, so its pixels vary in size. Huggle's pixels sit on one grid.
- **Heavy chrome.** Dark navy panels cover half the map, and the tone is techy rather than cozy.

### Two crowded cities (`reference/crowded-city-rooftops.jpg`, `reference/crowded-city-wide.jpg`)

Rod Hunt's illustrated isometric cities, added on 2026-12-08, when the owner found Huggle's streets lifeless beside them. They set **how full a view is**.

- **Every roof is in use.** A party behind a glass parapet among potted palms, a terrace with a table and a dog, a tennis court, a pool, a helipad. A roof is a floor with no ceiling, never a lid.
- **People gather as well as pass.** A queue along a shopfront, a crowd at every corner, tables outside a restaurant, a square with umbrellas round a fountain. Most of the people in the picture are standing or sitting with someone.
- **The street is full.** Taxis nose to tail, a bus, a scooter, cyclists, a lorry.
- **Each building is one strong colour**, and its neighbour another: red, orange, mustard, pink, teal glass. Roofs are pale, with a parapet round them.
- **What we change.** Their outlines are black and their roads grey; ours lean purple and warm. Their people are drawn one by one, where ours are 14 pixels of boxes, so a crowd reads by its colours and by where it stands.

### Three cities at night (`reference/night-rooftop-bands.jpg`, `reference/night-neon-voxel-block.webp`, `reference/night-pixel-city-park.webp`)

Pixel and voxel cities after dark, added the same day: Huggle's night was the day's picture tinted blue, with lit windows. They set **the night**.

- **Dark is a stage.** Walls fall back to deep blue, and what is lit carries the picture: grids of yellow windows, a strip of neon along the top of a shopfront, signs standing out from the walls in pink, red, blue and green.
- **Light lands on things.** A warm pool on the sidewalk outside each shop, and the wall beside a sign in the sign's colour. Lit and dark meet at a hard edge.
- **Night keeps its colours.** The park stays green and the water blue, only darker, and a wall under a lamp shows its own brick.
- **Life goes on.** Bands play on the roofs under strings of bulbs, carts sell at the curb, and taxis pass with their lights on.
- **What we change.** Their dark is near black; ours is the night sky's blue, with nothing black in it. Their glow is a soft blur; ours falls in hard steps on the art-pixel grid, like everything else.

## Rules Huggle draws from them

1. Colour mood and props from the voxel street; density and signs from the pixel city; how full a view is from the crowded cities; the night from the cities at night; faces and proportions from the characters; floating labels from isopolis.
2. Every building differs from its neighbours. Colour, material, trim and roofline are chosen per building from a seeded random source, so the choice is stable from run to run.
3. Ground floors are shopfronts with awnings and oversized signs that carry the shop's own name. Upper floors have white-framed windows, flower boxes and AC units, and brick walk-ups have fire escapes.
4. Roofs are lived in. A flat roof lies sunk behind a parapet in the wall's own colour, in tar, clay, silver paint or moss, and carries water towers, gardens, skylights that light up after dark, solar panels and sun loungers. Three in ten of the roofs with room have a deck: boards, a table, people standing about, and a string of bulbs. A large roof is furnished again for every 200 m² of it, ten times at most: one deck in a corner leaves it a lid.
5. Light falls in three or four flat steps. The darkest step mixes toward shadow purple. The light follows the real sun over New York: faces it lights turn gold toward sunset, but only warm ones, since gold on blue passes through grey; at night each colour falls back into the night sky's blue, and the lamps, signs, headlights and windows light what is near them, as "The night" below tells. The way from a warm colour to that blue passes grey, so dusk holds each colour as far from grey as its day or night colour, whichever is greyer, and warm walls pass through lilac. Weather keeps to the palette too: rain falls in light blue streaks, snow is cream cooled toward the sky, and fog and settled snow keep each colour's own hue, since one colour mixed over everything turns its opposites grey.
6. Outlines are one art pixel wide, darkened from the surface's own colour toward shadow purple, never black. Silhouettes go 85% of the way: green, purple's opposite, went near-grey at 70%. Where a crease catches the light, it is lifted in the surface's own hue, never toward cream: a lift toward cream turns blue glass grey.
7. Something moves in every view, at every zoom.
8. Every view has a pop of pink or green.
9. People gather as well as pass. Two sit at every café table and picnic bench, on the blankets spread over the lawns of the big parks, and on the sun loungers; people stand about on the roof decks and in the roof gardens, someone minds every kiosk and cart, and twos, threes and fours stand talking round a lamp on every plaza. The fountain plays. They come out as the streets fill, all of them once the streets are four fifths as busy as the rush, and none in a light rain or a steady snow: nobody keeps a table or a blanket in the wet.
10. After dark, light carries the picture. See "The night" below.

## The night

Night is not the day's picture tinted. The city falls back into the dark, and the lights bring parts of it forward again in their own colours.

- **The dark.** Each colour keeps its own lightness, at 13% in linear light, in the night sky's blue deepened, with a tenth of its own hue, so the city keeps its shape and cream walls stay lighter than brownstone. Leaves and lawns keep four fifths of their hue: a park at night is dark green, not a hole in the map. The moon stands opposite the sun and lights the faces turned to it, in the same four steps, so a wall still has a lit side.
- **Windows.** A window lights up at its own point of the evening and burns with its own light: of every twenty, eleven the window glow, four amber, three cream, one rose, and one a television, which flickers between two blues. Shop glass glows all night, and a skylight lights up as a window does, from the room below.
- **Signs.** Where people eat, drink and go out, a shop burns neon in a colour of its kind: a tube along the top of its sign board, and its letters in the same colour. The rest light their signs plainly: light letters shine cream, and a board with dark letters is lit from within, a lightbox. Japan's signs standing out from the walls are lit the same two ways. Neon comes in pink, cyan, green, amber, red, violet and cream, each a palette colour pushed further from its own grey than paint goes.
- **Pools of light.** Every lamp lights what is near it: street lamps, the lamp over four doors in five, shop windows on the sidewalk, neon on the wall beside it, the strings of bulbs over roof decks, the lamp on a café table, stalls, drink machines, subway globes in green, a lamp on the yard wall of a building no street reaches, headlights ahead of every car and red tail lights behind, each signal's lamp on the road beneath it, floodlights on the arch with a warmer lamp in its vault, and the fountain's water from within.
- **How a light falls.** It reaches a surface as far as the surface is near and turned toward it, and by it the surface shows its own daytime colour, tinted by the light as far as the light is coloured: a lamp shows brick as brick, and neon paints it pink. A face keeps half its moon shade, so what a lamp lights keeps its shape. The light falls in three hard steps, as a pool of light does in pixel art, and the way from the night's blue to warm light, which passes grey, is held as far from grey as its ends.
- **Where lights overlap, the strongest alone shows.** Pools join without a brighter seam, and two colours meet at an edge, unmixed: adding them made white blobs where a street's lamps crossed.
- **What shines glows.** A lamp, a neon tube, a lit window and a fountain's drops are drawn in their full colour whatever the dark, and neon, lamps and the drops glow one art pixel past their edge.
- **Outlines stay the night's.** A silhouette inside a pool of light is the same deep blue as outside it. Drawn on the lit colour, bright and warm against that blue, it turned grey.

## Regions

A place is built in its region's style, so Tokyo does not look like New York. Each region picks the facades, roofs and street furniture its streets are known for, from a building's floors, footprint, use and the map's building tag. Positions never change: only what stands on them.

- **New York**, the default: brownstones, brick walk-ups with fire escapes, cast-iron fronts and modern towers; flat roofs with water towers; lamp posts, hydrants and hot dog carts; yellow centre lines; traffic on the right.
- **Japan**: houses under pitched roofs of slate, brown tile or blue tin, with a first-floor balcony; flats with a solid balcony on every floor; shop buildings with vertical signs standing out from the front and water tanks on their roofs; utility poles at the curb carrying a transformer, a lamp and three wires to the next pole, in place of lamp posts; pairs of drink machines against a quarter of the street walls that have room; white centre lines; traffic on the left.
- **West Africa**: bungalows and storey buildings in pastel walls, under tin roofs in rust, red and blue, most of them hipped; iron grilles over the windows and balconies over the middle bays; water tanks, satellite dishes and laundry on the flat roofs; kiosks under umbrellas at the curb; white centre lines.

A roof is pitched only over a building of three floors or fewer whose outline nearly fills a rectangle 2.5 to 16 m across. It rises 0.6 m for each metre in from the eaves, at most 3.2 m, a little steeper than most, so it reads as a roof at this size.

## Palette

The palette in `src/art/palette.ts`, started from the brief's. Everything on screen comes from it or is derived from it.

The brief's lilac sidewalks and violet road were changed to sand and a warm asphalt at the owner's request on 2026-12-08. The sidewalks and the roofs mixed from them covered so much of every view that the whole city read purple. Shadows and outlines still lean toward shadow purple, so cool shade sits against warm ground.

| Name | Hex | For |
|---|---|---|
| sidewalkSand | `#e6c58f` | Sidewalks, plazas |
| road | `#72665f` | Roads: asphalt, warm and just off grey |
| brickRed | `#c4553f` | Brick walls |
| warmBrick | `#d9785b` | Lighter brick, brownstones |
| cream | `#f3e3c3` | Cast-iron and stone fronts, trim, the sun's colour |
| awningGreen | `#5faf6b` | Awnings, shopfronts |
| accentPink | `#f29bb5` | The pop of pink: awnings, flowers, hearts |
| parkGreen | `#7cc46a` | Grass, trees |
| water | `#5bb8d9` | Rivers, fountains |
| sky | `#9ed8f0` | Sky, and the light from above |
| shadowPurple | `#5b4a7a` | Shadows and outlines lean toward it |
| windowGlow | `#ffd27a` | Lit windows and lamps at night |

The tones in `src/art/tones.ts` are derived from it, each a palette colour mixed part of the way toward another as a painter would: a deep brick and a brownstone (brick toward shadow purple), a buff brick (warm brick toward cream), stone (cream toward the road), roofs (the road toward cream, or warm brick toward sand), window glass (sky toward shadow purple), a slate blue for awnings (water toward shadow purple), and the purple-maroon iron that replaces black on fire escapes, railings, doors, window grilles and wires. Pitched roofs are slate (water toward shadow purple), brown tile (warm brick toward shadow purple), or tin in rust, red and blue (warm brick, brick red and water, each a little toward shadow purple), and a lemon wall is the window glow toward cream. Sign letters are cream, deep purple or the window glow. Flat roofs are the road toward cream, warm brick toward sand or brick red, sky toward the road for silver paint, and park green toward the road for moss. The lights a window burns with are the window glow, amber (the glow toward warm brick), cream, rose (accent pink toward the glow) and a television's two blues; neon is accent pink, water, park green, the glow, brick red and a violet (accent pink toward shadow purple), each channel pushed 1.5 to 2 times as far from their mean, and a cream left as it is. The sky turns toward a sunset pink (accent pink toward the window glow) at golden hour, a night blue (shadow purple a quarter of the way toward water) after dark, and a lavender (sky toward shadow purple) under cloud. Fog is a pale lavender (accent pink toward sky), rain and a fountain's drops sky toward cream, and snow cream toward sky.

Skin is warm brick mixed toward cream for lighter skin, and warm brick or brick red mixed toward shadow purple for deeper skin; dark hair is shadow purple warmed with brick, and silver hair leans lavender, since a near-white mixed toward sky turned grey. Shirts come in the awning, flower and sky colours, trousers the slate, wood and deep purple tones, so a crowd reads as many colours at once.

## Scale

In an orthographic view at 30° pitch, a vertical edge appears at 0.87 times its length. At the stand-in's 0.25 m per art pixel, a person 1.7 m tall would be about 6 art pixels tall, too small for a face. The pixel city's people are about 10 pixels, and Huggle's friends need room for eyes and hair.

The starting point to tune against screenshots:

- People and friends about 12 to 16 art pixels tall at street zoom. The people of the streets are boxes 2.4 m tall with heads a third of their height: about 14 art pixels at street zoom.
- Street zoom near 0.15 m per art pixel, with characters drawn about 1.5 times real height and buildings squashed to about three quarters of theirs. A five-storey walk-up is then about 75 art pixels tall and a person about 15.
- A screen narrower than 600 CSS pixels gets two CSS pixels per art pixel instead of three, and a street zoom wide enough to show 40 m across its narrow side: about 0.2 m per art pixel on a phone 390 CSS pixels wide.

## Camera

Orthographic, 16° yaw, 30° pitch: lower than true isometric (35.3°), so the view shows more shopfronts and less roof. Manhattan's street grid runs about 29° off true north, so a 16° yaw looks down the grid's diagonal and shows both the avenues' and the streets' walls; at 45°, one set of walls was seen almost edge on. It turns in 90° steps.

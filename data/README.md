# Map data

`washington-square.geojson` is written by `pnpm map:fetch`, and `west-village.geojson`, `shimokitazawa.geojson` and `yaba.geojson` by `pnpm place:fetch <place>`. Each is checked against the map format in `src/map/schema.ts`. Do not edit them by hand: fetch them again.

`washington-square.geojson` is a database derived from:

- **OpenStreetMap**, © OpenStreetMap contributors, available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See https://www.openstreetmap.org/copyright.
- **NYC Open Data**: Building Footprints (heights and years built) and Forestry Tree Points (street trees), under the [NYC Open Data terms of use](https://opendata.cityofnewyork.us/overview/#termsofuse).

The other three are derived from OpenStreetMap, as above, and from [Overture Maps](https://overturemaps.org), release 2026-11-18.0, whose buildings are under the ODbL 1.0 and whose businesses each carry their source's licence. Each file's `area.sources` lists the sources it holds with the notice each asks for. Among them:

- Google Open Buildings, and Qian Shi et al., *A First High-quality Vector Data of Buildings in East Asian Countries* (doi:10.5281/zenodo.8174931): building outlines under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Global ML Building Footprints, licensed by Microsoft under the ODbL.
- Businesses from Meta, Microsoft, BrightQuery, Uberall, PinMeTo and DAC under the [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/), and from AllThePlaces under CC0 1.0.
- Businesses from Foursquare: Copyright 2024 Foursquare Labs, Inc. All rights reserved. Available under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0), transformed by Overture into its own format and by Huggle's script into this one.

Overture's full list is at https://docs.overturemaps.org/attribution/.

Because they are derived from OpenStreetMap, the files in this folder are made available under the ODbL 1.0. This licence covers the data here only; it says nothing about the code elsewhere in the repository.

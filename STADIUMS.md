# Stadium rendering

RioVisualizer owns the park visuals. The executable and browser clients supply the camera, simulation clock and gameplay overlays. The checkout named `RioVisualizer-pyrio-1.0` uses the **v1.1.0** pyrio submodule.

## Preview

From this checkout, run `npm ci` once for local Three.js and Playwright, then `python3 web_server.py`. Open [Stadium Studio](http://127.0.0.1:5261/studio.html) or the [hit visualizer](http://127.0.0.1:5261/). Chrome is needed for automated capture. Studio preserves the camera across park and material changes. Motion starts paused. Save view and Recall use the current browser's local storage.

The normal view uses the park's SVG, Three.js geometry and procedural shading. Classic palette shows the earlier collision colors and mowing shader with the current props. Raster reference loads the larger paint payload only on request. Collision shows the physics mesh. Night uses Mario Stadium's night theme. Each of these options is for development.

## Studio world prototype

Use Materials in Stadium Studio and scroll out, choose Coast or Region, or click World map. The link `/studio.html#world` opens the overview. Select a marker to fly to that field. Scrolling or dragging during travel interrupts it. The Motion checkbox animates the water. Camera travel also works with motion off and respects the browser's reduced-motion setting.

The layout in `web/archipelago.js` follows the Challenge Mode object table at an illustrative scale of 46 metres per map unit. Yoshi Park and Toy Field sit on the centers of their platforms instead of the off-center prop pivots. The hand-drawn `web/parks/archipelago.svg` follows the central bay, jungle river, beaches and bridge crossings. The original scene cuts off at the edges, so the outer coasts are illustrative. `web/relief.js` uses the shoreline to shape a height mesh with level shelves under each playing field. `web/landmarks.js` places the structures in field coordinates, including the two raised decks at Toy Field. Mario faces east. On the north-up map Peach Garden turns 45° counterclockwise, Yoshi Park turns 90° clockwise and Toy Field turns 45° clockwise. These angles use the center of each playing field as the pivot. The pipe stays at the western landing. The map rotates around the active field so the beach stays under Mario's stands all the way to the overview. Nothing changes the replay coordinates.

Edit the route network in the `trails` path in `web/parks/archipelago.svg`. Studio samples the distance to the paths and beach markings once into a 1024 × 1024 two-channel texture (2 MiB). The terrain shader draws the edges at screen resolution. The standalone SVG uses its own strokes, which Studio removes before baking the terrain colors.

Run `node tools/build-miniatures.mjs` against the Studio server after changing park models or SVG field plans. Set `RENDER_BASE` if necessary. The generator uses the daytime version of `buildPark` for each stadium, removes the sky and surrounding terrain, snaps geometry, drops small faces and bakes simple vertex lighting. It writes `web/parks/miniatures.json` with horizontal positions in quarter-metres, heights in centimetres and packed sRGB colors. The extra vertical precision separates the SVG layers and the rims and faces of Toy Field’s buttons when the triangles are batched. No original game files are needed. Check the result with `node tools/check-parks.mjs`.

Mario Stadium and Yoshi Park share their coastline with the world map all the way down to field level. At the other five parks, the surrounding terrain gives way to the park's local horizon between 390 and 175 metres. The camera returns to a north-up view at altitude.

The miniatures load once per renderer on zooming out. Between 790 and 1,350 metres the miniature and detailed model have the same scale and orientation. `web/park-blend.js` saves the rendered field in a reusable GPU texture, redraws the map within a rectangle around the park and blends the two views. This keeps the depth tests for each field independent. Only this distance range uses the extra pass. Beyond 1,350 metres only the miniatures are drawn. They grow up to 15% wider and 40% taller for legibility.

Run `node tools/check-zoom.mjs` against the same server to check the transition in both directions at all seven parks. It checks that the diamonds line up, verifies that the midpoint matches an even blend of the two renders and compares the projected playing surfaces at two depth precisions. A disappearing inlay, target or button changes a patch of pixels. The test allows minor antialiasing differences at edges.

The map and the transition are isolated to Studio. They do not run during still exports or in either playback client.

## Data ownership

- pyrio 1.1 supplies gameplay, base and mound coordinates and hazard parameters. Use its public geometry API for shared placement and rules.
- The original mesh order links the surface indices to collision triangles. The renderer retains the raw strips for indexed paint and debug views. The wall profile is a camera approximation. Never use it for collision decisions.
- `web/park.js` combines the bowl, hazards and diamond. `web/surfaces.js` supplies the materials. `web/markings.js` draws lettering. The SVG plans use metres with home near the origin and positive Z toward centre field. The world mirrors X once.
- Set `authored` in the plan JSON for custom drawings. The trace tool leaves those plans intact. Keep original game exports local and out of the repositories.

## Peach Garden reference

Choose **Game view** in Studio and the [corrected editor viewer](http://127.0.0.1:5278/?park=17). The camera clears the royal box behind home plate. Run `python3 tools/check_peach_field.py /path/to/park.glb` against entry 17, section 3, Group02. It checks the 807 path, border, terrace, mound and fountain vertices in `web/parks/garden-diamond.svg`. Chalk and decorative elements are drawn separately. The editor displays a static prop set. Playback uses pyrio's block placements from the table in `sta_c4.c`.

The palace in `web/garden.js` uses the stadium shell, with a simplified crown motif and a finished rear elevation for the island view. The entrance stays at Z = 87.6 m. Only Studio grows the palace from 185 to 785 m. The miniature generator uses the same transform and retains quarter-metre precision on the facade to keep the doors clear of the stonework.

The seating in `web/gallery.js` follows both banks of aisles in Group03. Both tiers are empty, with stone steps and red aisles. The boxwood uses the cut profile from Group03. The fountain uses the twenty-sided section from Group02 and the launch intervals and velocities from `sta_c4.c`. Its spray is decorative and independent of replay events.

## Yoshi Park reference

Choose **Game view** to match the camera in the [local reference viewer](tools/reference/README.md). Use the corrected MSSB-Editor exporter for entry 15, section 3. Run `python3 tools/check_yoshi_field.py /path/to/s3_Group01.glb` to check the 107 retained clay, bullpen and mound vertices against that model. The two dugout patches end at the back fence. Run `node tools/check-zoom.mjs` to verify the 12 boundary points against the collision rails and compare both patches with the miniature. Both the emblem and the mound petals in `web/parks/yoshi-diamond.svg` are editable curves. The green base rims are raised bands of grass.

`web/meadow.js` builds the folded tower, one cottage with a side wing, paper trees, flowers, rails and turf apron. In Studio the tower and cottage grow between 180 and 785 metres from the camera target. Their heading stays fixed. The miniature generator bakes the same models at their final scale with the sails at rest. The small island sits east of the park in the world terrain. Playback uses a local coastline and a simplified island.

## Mario Stadium reference

Choose **Infield** in Studio for an overhead crop. The day and night models have slightly different vertex rounding. Both views use a single day-based SVG. The raised mound uses the existing collision surface, with the outer lip drawn in the SVG. The visible bags and chalk use rendered field coordinates in `web/diamond.js` and `web/parks/mario-diamond.svg`. Throwing targets and fair territory still come from pyrio. The simplified grandstands, lighting and shoreline are presentation details.

Export entries 8 and 9 into the local reference directory as described in `tools/bake_paint.py`. Run `python3 tools/check_mario_field.py /tmp/ref` to compare the 103 SVG vertices for the track, clay, grass cutout, home circle and mound with their corresponding model primitives. The check measures the nearest model vertex in the ground plane, allowing 1 mm by day and 6 mm by night. Review joins, chalk, bases, perspective and lighting separately in Studio.

## Check and publish locally

With the standalone server running, use the following commands from RioVisualizer.

```sh
node tools/check-parks.mjs
python3 render_stadiums.py
```

Set `RENDER_BASE` for a non-default localhost port and `SHOTS` to an output directory for the check's optional previews. The checker cycles all seven parks and comparison modes, rejects network assets and verifies a stationary broadcast needs no additional frames. The still exporter produces the base image, depth-masked glow overlay and projection matrix. Keep the camera and matrix together when importing a render.

In ProjectRio-frontend run `RIO_VISUALIZER=/absolute/path/to/RioVisualizer npm run sync:stadiums` with Python 3 available, then `npm run check`. The sync checks every collision collection before exporting. It writes the generated modules in `components/visualizer/park`, the small park payloads next to the existing collision JSON and the draft images in `public/stadiums/renders`. The separate two-dimensional tracker uses its own camera and art.

PRSH uses the vendored Three.js 0.169 modules and the visualizer submodule. For local development or a preview build, set `PRSH_RIO_VISUALIZER` to this checkout's absolute path before launching PRSH or running its PyInstaller build. A release should pin the reviewed RioVisualizer commit in the PRSH submodule. The packaged runtime always loads its bundled files.

## Broadcast performance

Cinematic playback selects broadcast mode by default. It caps pixel ratio at 1, targets at most 30 drawn frames per second during playback and uses one cached 1024-pixel sun shadow. The animation clock still indexes the original 60 Hz samples. The idle check excludes intentional camera motion such as the spray chart orbit.

For an on-device comparison, keep OBS output size and the running game fixed. Compare OBS Stats with the source hidden, held on Bowser Castle and replaying the same hit. Check rendering lag, encoding lag and game frame time separately. Headless draw counts cannot predict available GPU time while streaming.

# Stadium rendering

RioVisualizer owns the park visuals. The executable and browser clients supply the camera, simulation clock and gameplay overlays. The checkout named `RioVisualizer-pyrio-1.0` uses a PyRio submodule based on **v1.1.0** with the Wario Palace hazard updates.

See the [Bowser Castle art direction and handoff](BOWSER_CASTLE.md) for the visual goals.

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

## Bowser Castle reference

[Championship lighting](http://127.0.0.1:5277/studio.html?park=Bowser%20Castle&shot=Game%20view&night=1&motion=1) is optional. Use the Championship switch in Studio or the stream view, or pass `night=1` to the still renderer. The standard castle stays selected by default. Hosts can call `setNight(true)` on the hit renderer or pass `getTheme('Bowser Castle', true)` to `buildPark` and `applyEnvironment`. The lava and sparks advance with the park’s existing clock.

Compare [Game view in Studio](http://127.0.0.1:5277/studio.html?park=Bowser%20Castle&shot=Game%20view) with [editor entry 11 and prop bank 22](http://127.0.0.1:5278/?park=11&props=1). Run `python3 tools/check_castle_field.py /path/to/field.glb` with the editor’s section 3 export. This compares horizontal landmarks against Group02 and the outer deck against collision. The inner home hexagon is simplified.

Keep the three deck holes paired with their lava contours in `castle-diamond.svg`. The skirts in `web/castle.js` connect corresponding vertices. The grates remain at field level, with the molten surface 3.969 m below. The island must clear the pits even with the miniature at 140% height. Run `node tools/check-zoom.mjs` after rebuilding the miniature.

Enable [Motion in Studio](http://127.0.0.1:5277/studio.html?park=Bowser%20Castle&shot=Game%20view&motion=1) to rehearse two PyRio hits into opposite corners. Run `node tools/check-castle.mjs` to check their timing. In replay hosts, pass `hazards.setEvents(path.events, defenders, path.points)` and include its returned frame in the playback duration. Call `hazards.update(nowMs, playFrame)` at 60 game ticks per second, then draw the scene and labels with `hazards.cameraFor?.(camera) ?? camera`. Each landing shakes this temporary view for 60 ticks unless reduced motion is enabled. Passing null for the frame clears motion. Omitting the frame allows ambient fire in viewers without a replay clock.

The fireball arcs use the six PyRio spawners and the update order from `sta_c1.c`. The replay lacks console launch rolls, so each vent has a repeatable visual sequence. The side vents test the descending arc against the channel floor and sloped banks. The seven embers follow the launch orientation, and a single batched translucent trail bridges the gap to each head. The effects do not simulate burns, ball strikes or fielder avoidance. As in `thwomp_setFaceTexture`, the closed eyes appear only in the perched state. The angry expression lasts from windup through the last return movement.

## Wario Palace reference

Use [Game view in Studio](http://127.0.0.1:5277/studio.html?park=Wario%20Palace&shot=Game%20view) alongside the [corrected editor](http://127.0.0.1:5278/?park=14&props=1&cut=0&view=-1,57,63,0,15,-48,53,1,0). Entry 14 section 3 contains the arches. The pen barriers (type 0x8B) remain available to raycasts and PyRio, but are invisible in studio, classic and paint views.

Use MSSB-Editor with the raised inlay and placement fixes. Its export places the mound between the sand and the rays, applies the game’s 0.75 scale to entry 23 sections 2 and 4, and places the section 11 birds and the sand stars in sections 20, 22 and 24. The [angled view](http://127.0.0.1:5278/?park=14&props=1&cut=0&view=47.965,44.769,38.535,-11.715,0,-70.434,40.561,1,0) approximates the supplied game screenshot.

The authored plan in `web/parks/wario-diamond.svg` uses field metres. The infield follows the outer fade of Group01 draws 1 and 2, including the home apron. Its edge uses the same distance calculation as DK Jungle. The raised mound uses the collision surface. `web/palaceScene.js` batches the masonry, plaster and trim separately and keeps the original faceted head. Section 3 draws 69–72 give the corner towers their hexagonal plan, open arches and 59.19 m finial height. The exterior closes the backs of the sets for island views. The home rugs run from −3.54 to 1.69 m along the field axis. The four dugout palms stand just inside the wall to clear the collision surface. The monument in `web/palaceBust.js` uses the original collision faces, a striped dome and procedural gold shading. Only the optional [reference viewer](tools/reference/README.md) needs the matching editor checkout. The doors and terrace use the existing stepped ground. A gold cup stands on the small statue plinth. The four braziers share a single animated draw, using the park clock and noise texture. Enable **Motion** in Studio to preview them. The dugout and architectural collision triangles still participate in raycasts.

The Chomps use three hand-built jaw poses. The awake and attack loops follow entry 23, sections 29–31, at half a key frame per simulation tick (`actor_util.c`). `web/chompMotion.js` follows the spring solver, attack and return in `sta_c2.c`. Seven links run between eight points with a pinned stake and rotating socket. The visible rings lengthen under tension to stay interlocked. The renderer caches the motion for replay and seeking. It lets the Chomp hop back and settle after the ball stops.

The pinned PyRio 1.1 checkout drives the timing in `pyrio/src/pyrio/sim/_live_ball.py`. Pass the trajectory to `hazards.setEvents(events, defenders, points)` so both Chomps can look at the ball even on plays with no hazard events. Stalking, disengagement, launch and bite follow PyRio events. Older replays with only a lunge event launch directly. Use the updated submodule together with the visualizer to reproduce the new timing.

- In `chompState1_awake` the Chomp turns on each live tick when the ball is at most 10 m high and within 60° of its **current** heading. There is no distance gate for turning. Range is then measured in 3D from 4.5 m above its feet. With an attack left, a ball within 12.5 m prompts an immediate lunge. Out to 21.25 m it starts hopping in place.
- In `chompState3_longDistanceAttack_Stalk` it holds its aim until landing, every 22 ticks at 60 Hz. It re-aims without a cone test, lunges at a ball within 12.5 m horizontally and at most 10 m high, or disengages beyond 21.25 m. Otherwise it hops again. A launch after stalking starts with zero vertical speed. A direct launch starts at 0.3 m per tick. Both first move forward on the following tick.
- The game can also attack a ball held by a fielder within the initial activation range, or on a stalking landing regardless of distance, subject to the height check. PyRio's live-ball flight has no fielder possession or knockout timeline. Each Chomp has one attack per play. Contact is sample zero and tracking begins with the first simulated tick. Collisions during the return are omitted. A tornado carrying a ball is distinct from a fielder holding it.

At setup or a change of sides, each Chomp has a 30% chance of sleeping. Stat-file replays keep the state across contacts in the half-inning, including when seeking out of order. Standalone hits use the hazard seed or PyRio's explicit `chomp_sleep` pair (right, left). A sleeping Chomp ignores nearby balls until struck. When `fielder_paths` are supplied, the first eligible fielder within 12.5 m gives one 40% chance to wake per play. Stat files lack those paths. The exact sleep rolls are unknown.

Entry 23/31 uses a slow jaw cycle of 200 ticks while sleeping and holds the open pose while waking. The closed eyelids and rising marks are procedural approximations of eye texture 3 and the three camera-facing actors in `fn_3_D1848`. A wake event removes the marks and starts the 0.5 m per tick hop. It lands after 27 ticks, even if the replay's last sample was earlier. To check this, replay the two hits in `tools/check-palace.mjs` with hazard seeds 17 and 28.

The sand column in `web/palace.js` combines the silhouettes of sections 13 and 15. Its spin direction comes from the capture event and it slows over 150 frames after release, following `palaceNadoLogic` in `sta_c2.c`. Thirty ground puffs fade around a fixed six-metre circle.

Run `node tools/check-palace.mjs` with Studio running to test both gates, both spin directions, Chomp lunges, returns and replay seeks using simulated hits.

## DK Jungle reference

Compare **Game view** and **Plate** with the [corrected editor viewer](http://127.0.0.1:5278/?park=19). Use entry 19, section 3, Group01 for the static field. Run `python3 tools/check_dk_field.py /path/to/park.glb` to compare 411 SVG vertices on the dirt, banks, wooden pads, rims and mound. The chalk and red paint are separate. The river and raised pitching surface use the collision mesh. The original out-of-play triangles still stop home-run replays, while the visible scenery is built in `web/jungle.js`.

The temple follows the three column centres in Group01 at Z = −8.3, 11.7 and 31.7 m. The carvings and canopy are stylized. Both waterfalls share one mesh and the replay clock. Soil shading uses the distance to the SVG boundary, cached once at quarter-metre resolution. The first riverbank path follows the grass from right to left and the second runs back from left to right. Preserve that order when editing the drawing.

The launcher rest pose comes from entry 26, section 8 and `fn_3_F5C30` in `sta_c5.c`. That routine negates both height and yaw before applying the control transform. The corrected editor places the pads at Y = 4 m and the bores face inward. Each carriage supports a tube with a 3.51 m bore radius. Its opening is at Y = 15.38 m and the horizontal axes cross at Z = 68.089 m. The smaller barrel in the opening follows the tapered shoulders, bevels and inset heads of entry 26, section 2. The pose is static. The game camera in Studio is fitted to the bases, banner corners and launchers in the supplied DK Jungle screenshot.

The water runs from the falls to the first-base gate and bends under the bridge. The channel shares its edges with the cut banks. Beyond the bridge the stream narrows from 15 m to 6 m and turns north under the canopy. This illustrative continuation joins a stream on the island that runs down to the coast. The stream shares the boardwalk distance texture and adds no draw calls. The field and miniature sit 8 cm above the island deck. A shallow depression keeps the map below the water through the handoff. The two channels of the soil texture measure distance to grass and water respectively. Group01 primitive 48 supplies the axis and bore of the left-field wheel. Each side of the tent spans half of texture 46. Its stripes are drawn locally, with two repeats of the stripe pattern across the awning.

The three patrols use the zone corners and movement rules in `sta_c5.c`. They travel 0.08 m per game frame in 20-frame runs, turn by up to half a degree per frame and chase at 0.12 m per frame when the replay supplies fielder positions. A fixed seed makes seeking repeatable. The original random state, live fielder tracks, attachment and knockback are unavailable here. The motions are visual only and leave pyrio collision results untouched. With Studio running, `node tools/check-jungle.mjs` checks one minute of movement, replay seeks, chase speed and rendered flow at five points.

For a direct outfield comparison use [this overhead editor view](http://127.0.0.1:5278/?park=19&props=1&view=2,98,-60,2,0,-110,60,1,0). The gate opens onto the two cascades in entry 26, section 15. Check the unlettered banner at Group01 primitive 42, the timber screens in 49–55, the tent in 61 and the right-hand stack of five casks in 67. The red and gold hem stays in place. Lettering and badges are intentionally omitted. The far tree line is a procedural illustration on a curved surface. No editor images are shipped.

The volcano grows between 180 and 785 metres in Studio, with its front anchored behind the centre-field fence. The miniature builder bakes the same crater at full size. Steam fades before the handoff so the vent is readable on the island. Rebuild the miniatures after changing the summit or its scale. Check both zoom directions with `tools/check-zoom.mjs`.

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

PRSH uses the vendored Three.js 0.169 modules and the visualizer submodule. Its offline bundle needs `addons/loaders/SVGLoader.js` and `addons/utils/BufferGeometryUtils.js` from the same Three.js release alongside OrbitControls and CSS2DRenderer. For local development or a preview build, set `PRSH_RIO_VISUALIZER` to this checkout's absolute path before launching PRSH or running its PyInstaller build. A release should pin the reviewed RioVisualizer commit in the PRSH submodule. The packaged runtime always loads its bundled files.

## Broadcast performance

Cinematic playback selects broadcast mode by default. It caps pixel ratio at 1, targets at most 30 drawn frames per second during playback and uses one cached 1024-pixel sun shadow. The animation clock still indexes the original 60 Hz samples. The idle check excludes intentional camera motion such as the spray chart orbit.

For an on-device comparison, keep OBS output size and the running game fixed. Compare OBS Stats with the source hidden, held on Bowser Castle and replaying the same hit. Check rendering lag, encoding lag and game frame time separately. Headless draw counts cannot predict available GPU time while streaming.

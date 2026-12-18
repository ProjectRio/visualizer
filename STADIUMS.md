# Stadium rendering

RioVisualizer owns the park visuals. The executable and browser clients supply the camera, simulation clock and gameplay overlays. The checkout named `RioVisualizer-pyrio-1.0` uses the **v1.1.0** pyrio submodule.

## Preview

From this checkout, run `npm ci` once for local Three.js and Playwright, then `python3 web_server.py`. Open [Stadium Studio](http://127.0.0.1:5261/studio.html) or the [hit visualizer](http://127.0.0.1:5261/). Chrome is needed for automated capture. Studio preserves the camera across park and material changes. Motion starts paused. Save view and Recall use the current browser's local storage.

The normal view uses the park's SVG, Three.js geometry and procedural shading. Classic palette shows the earlier collision colors and mowing shader with the current props. Raster reference loads the larger paint payload only on request. Collision shows the physics mesh. Night uses Mario Stadium's night theme. Each of these options is for development.

## Data ownership

- pyrio 1.1 supplies gameplay, base and mound coordinates and hazard parameters. Use its public geometry API for shared placement and rules.
- The original mesh order links the surface indices to collision triangles. The renderer retains the raw strips for indexed paint and debug views. The wall profile is a camera approximation. Never use it for collision decisions.
- `web/park.js` combines the bowl, hazards and diamond. `web/surfaces.js` supplies the materials. `web/markings.js` draws lettering. The SVG plans use metres with home near the origin and positive Z toward centre field. The world mirrors X once.
- Set `authored` in the plan JSON for custom drawings. The trace tool leaves those plans intact. Keep original game exports local and out of the repositories.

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

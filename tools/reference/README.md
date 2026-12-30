# Stadium reference camera

Run `python3 tools/reference/serve.py` after `npm ci` in RioVisualizer. The sibling MSSB-Editor checkout must already be configured for your local game. Use `--editor /path/to/MSSB-Editor` or `--port 5278` to change the defaults.

Open [Yoshi Park](http://127.0.0.1:5278/?park=15) or its [orthographic field plan](http://127.0.0.1:5278/?park=15&shot=Field%20plan). Drag to orbit, right-drag to pan, scroll to zoom and double-click to focus. Cutaway clips foreground stands in perspective. The two parallel projections preserve distances for measuring field features. Game view is a perspective fit to the supplied Yoshi Park image. Eye and target are shown in game metres with positive Z toward centre field.

Copy view link saves the camera, park, aspect ratio, cutaway and prop visibility in a local URL. Save PNG renders the canvas without controls at 2449 pixels wide. Run `node tools/reference/check.mjs` with Chrome installed to test the seven parks, Mario night, the camera link, PNG dimensions and Yoshi’s playing surface.

The server binds to loopback and only serves the viewer, local Three.js modules and stadium exports. Use the [matching MSSB-Editor branch](https://github.com/matt-gree/MSSB-Editor/tree/codex/stadium-review) for independent mask UVs and the extra shading and reflection layers on the Wario Palace monument. The viewer imports these material helpers directly from the editor checkout. The camera refuses older single-map exports that can give Yoshi Park black rings. No game files belong in Git or the playback bundles.

For Bowser Castle, compare [Game view in the editor](http://127.0.0.1:5278/?park=11&props=1) with [Game view in Studio](http://127.0.0.1:5277/studio.html?park=Bowser%20Castle&shot=Game%20view). Both cameras clear the backstop towers. This is a comparison angle chosen for visibility. Use the [diamond plan](http://127.0.0.1:5278/?park=11&props=1&view=0,100,-19,0,0,-19,53,1,1) to measure the paving and the [side view](http://127.0.0.1:5278/?park=11&props=1&view=14,22,-42,42.5,0,-60,45,1,0) to see the sloping stone below the grate. The static model shows the Thwomps in their perched positions and omits moving fireballs.

### Columns and Thwomp landings

Check the [landing](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=-34,10,-59,-53,9,-79,38,1,0) at y=5 m. The tower door starts at this level. The low wall joins the sides of the tower. The [cannon](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=29,27,-90,28.8,25,-105,38,1,0) in Group03/102 sits on the 23.59 m pedestal. Its barrel pitches up 30 degrees.

The [raised bridge](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=24,10,-40,56,8,-49,42,1,0) in Group03/52–55 leans 25 degrees from vertical. The [line](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=29,9,-29,54,9,-54,43,1,0) continues up the front diagonal face of the post. Run `node tools/check-castle.mjs` against the Studio server to verify that both doorway recesses stay clear and that the bridge collision planes stay invisible.

### Center field statue

Use these [front](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=0,20,-62,0,18,-94,35,1,0), [three-quarter](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=-21,20,-69,0,18,-96,35,1,0), [profile](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=31,19,-91,0,18,-99,39,1,0), [low](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=0,10.5,-67,0,18.6,-94,35,1,0) and [overhead](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=0,53,-96,0,17,-97,47,1,0) views to check the carving in `web/castle.js`. Match the camera in Rio by negating both X and Z for the eye and target. Check the central ridge of the muzzle and the angle of the projecting brows before tweaking light. The [left hand](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=-10,17,-82,-8.3,13.5,-94,37,1,0) and [right hand](http://127.0.0.1:5278/?park=11&props=1&cut=0&view=12,15,-82,8.3,13.5,-94,37,1,0) have different grips. Check contact with the wall from both sides.

## Fidelity

C3's display state packs texture environment modes from the low nibble up. See `mssb-dtk/libs/C3/src/geoPalette/DisplayObject.c` cases 10 and 12 and the texture binding logic in case 1 of the state handler. At Yoshi Park, the first map supplies intensity as coverage and the second supplies independently tiled colour. The outline uses textures 15 and 6, the grass rims use 17 and 6, and the mound rim uses 17 and 12. The reference viewer uses these two UV sets directly. The editor retains a combined fallback for ordinary GLB readers.

This is a static model viewer. It does not run the console's full material or animation pipeline. The folded paper edge filtering, water colours and light intensities are approximations. Wario Palace relies on MSSB-Editor for the raised mound layer, sand stars, 0.75 Chomp scale and hovering vanes. The sand column appears only during a capture in play. The plant rest transforms come from `sta_c3.c`. Toy Field uses the existing panel placement and colour data in RioVisualizer. Some views expose areas outside the bounds drawn by the original game.

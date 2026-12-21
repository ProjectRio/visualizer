# Stadium reference camera

Run `python3 tools/reference/serve.py` after `npm ci` in RioVisualizer. The sibling MSSB-Editor checkout must already be configured for your local game. Use `--editor /path/to/MSSB-Editor` or `--port 5278` to change the defaults.

Open [Yoshi Park](http://127.0.0.1:5278/?park=15) or its [orthographic field plan](http://127.0.0.1:5278/?park=15&shot=Field%20plan). Drag to orbit, right-drag to pan, scroll to zoom and double-click to focus. Cutaway clips foreground stands in perspective. The two parallel projections preserve distances for measuring field features. Game view is a perspective fit to the supplied Yoshi Park image. Eye and target are shown in game metres with positive Z toward centre field.

Copy view link saves the camera, park, aspect ratio, cutaway and prop visibility in a local URL. Save PNG renders the canvas without controls at 2449 pixels wide. Run `node tools/reference/check.mjs` with Chrome installed to test the seven parks, Mario night, the camera link, PNG dimensions and Yoshi’s playing surface.

The server binds to loopback and only serves the viewer, local Three.js modules and stadium exports. Use the [matching MSSB-Editor branch](https://github.com/matt-gree/MSSB-Editor/tree/codex/stadium-review) for independent mask UVs and the extra shading and reflection layers on the Wario Palace monument. The viewer imports these material helpers directly from the editor checkout. The camera refuses older single-map exports that can give Yoshi Park black rings. No game files belong in Git or the playback bundles.

## Fidelity

C3's display state packs texture environment modes from the low nibble up. See `mssb-dtk/libs/C3/src/geoPalette/DisplayObject.c` cases 10 and 12 and the texture binding logic in case 1 of the state handler. At Yoshi Park, the first map supplies intensity as coverage and the second supplies independently tiled colour. The outline uses textures 15 and 6, the grass rims use 17 and 6, and the mound rim uses 17 and 12. The reference viewer uses these two UV sets directly. The editor retains a combined fallback for ordinary GLB readers.

This is a static model viewer. It does not run the console's full material or animation pipeline. The folded paper edge filtering, water colours and light intensities are approximations. Wario Palace relies on MSSB-Editor for the raised mound layer, sand stars, 0.75 Chomp scale and hovering vanes. The sand column appears only during a capture in play. The plant rest transforms come from `sta_c3.c`. Toy Field uses the existing panel placement and colour data in RioVisualizer. Some views expose areas outside the bounds drawn by the original game.

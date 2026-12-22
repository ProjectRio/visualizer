# Bowser Castle art direction and handoff

Aim for **Mario Superstar Baseball as you remember it, seen through a clean, freely movable camera**. Keep the original proportions, staging and playful material contrasts. Give the shapes crisp edges and the lighting enough softness to make them feel like parts of one place. A player should recognize the park from the diamond alone. From the island, one clear silhouette should do the same job.

## Start with evidence

1. Work in RioVisualizer's authored color view. Read [STADIUMS.md](STADIUMS.md) and [the reference camera guide](tools/reference/README.md). Before drawing anything, save matching views of the current park and the **corrected MSSB-Editor**. Start with [entry 11](http://127.0.0.1:5278/?park=11) and the associated prop bank 22. Capture the game angle behind home, an orthographic field plan, center field, both corners and the reverse view toward the dugouts. Save the camera links. Check both sides before assuming symmetry.
2. Use supplied game shots to judge what actually appears, the model for dimensions and the decomp for runtime placement, visibility and motion. The static editor can misread masks, depth order, transforms or lighting. Resolve conflicts before building around them. Keep original assets and reference exports local. Use the raster view for comparison only.
3. Write a short plan identifying measured features, uncertain details and what you intend to simplify. Show the matched reference views first. Keep the first review focused on the field and the main game camera.

## Build in this order

**Field.** Replace the provisional shapes in `web/parks/castle-diamond.svg` with measured paths in field metres. Check the outline, base paths, bags, home apron, mound profile, foul lines, star panels, grate edges and wall openings against the same camera. Preserve asymmetric cuts, steps and slopes. Keep the gameplay mesh and raycasts intact. A collision barrier alone is insufficient evidence for a visible wall. Verify the low barriers near the alcoves and behind home. Give flush details stable depth at every zoom.

**Materials and light.** Use broad color areas, a few readable facets and controlled changes in value. Let seams, bevels, edge wear and contact shadows explain where pieces join. Keep texture contrast low enough that the ball, bases and field markings read first. Check at broadcast size. If the first thing you see is noise, repeated brick outlines or a glow effect, reduce it. Keep the authored SVG editable and use shared procedural materials for surface detail. Avoid automatic raster tracing, photographic grime, hard black borders and decorative clutter.

**Castle.** Preserve the enclosed arena, proportions of the openings and rhythm of the surrounding walls. Establish the major silhouettes and recesses before adding trim. Spend detail where it changes the silhouette, identifies a material or clarifies a hazard. Leave seats empty. Omit promotional text, logos and incidental lettering. Keep recognizable architectural motifs where the references support them. When a small ornament reads poorly, simplify it or leave it out.

**Lava and motion.** Start with the grates and the dark stone around them. Test a restrained orange heat source under the metal, darker slow-moving patches and a small amount of warm light on nearby edges. Preserve the grate pattern and the darkest recesses. Reserve the brightest accents for active hazards. Avoid an overall red wash, boiling noise, constant showers of sparks and large bloom halos. Compare still and moving views. Check `loadBowserCastle`, `BowserStadFireSpawners`, `flameControl` and `thwomp_slamControl` in the sibling `mssb-dtk/src/game/stadium/sta_c1.c`. Follow the game clock and distinguish a visual effect from a collision or a trigger.

**Zoom out last.** Give the existing structure a simple finished exterior where the game camera never looked. Anchor it to the island, cover exposed undersides and keep a clear view of play. Use the same landmark for the close view and miniature. Keep its base and heading fixed as it grows. Check for floating walls, terrain gaps, objects cutting through masonry, sudden rotations and flashing inlays. Take the most creative freedom with distant surroundings, the least inside the fence.

## Calibrate against the other parks

- Mario Stadium sets the level of restraint for empty seating, surface variation and light.
- Yoshi Park shows how one distinctive material can carry an entire park. Give stone, metal and heat equally distinct treatments here.
- Peach Garden sets the standard for measured field contours and readable, simplified architecture.
- DK Jungle shows how to hide the end of a set and carry a landmark into the map.
- Wario Palace is the guide for faceted masonry, selective detail and slow flame motion. Match Bowser's own palette and lighting.

## Verify before handing back

- Use PyRio 1.1 for shared placements and gameplay. Put reusable simulation changes there. Keep presentation in RioVisualizer and the island transition in Studio. Include new shared modules in `tools/export_parks.py`. Check compatibility with both the frontend and PRSH's vendored Three.js 0.169.
- Budget for an M1 MacBook Pro running the game and OBS. Batch static geometry, instance repeated props and share shader inputs. Keep the 60 Hz replay clock independent of drawing speed. Preserve the 30 fps broadcast cap, cached shadows and zero idle redraws. Compare draw calls and frame times with the baseline. Report device performance only when measured on that device.
- Follow [the Studio workflow](STADIUMS.md). Add a field geometry check, test hazard timing and seeking, rebuild miniatures, and run `tools/check-parks.mjs` and `tools/check-zoom.mjs` against the same server. Review both zoom directions and the backs of structures. Verify daylight and glow with effects disabled as well as enabled.
- Share matched stills from the game angle, overhead, a hazard close-up and midway to the island. State what was measured, what was inferred and what remains unverified. Leave the preview accessible. No video needed.

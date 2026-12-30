// Stream-view themes. One entry per stadium file stem.
//
// The vector field and the collision mesh use procedural materials by default.
// Studio also supports the baked Paint reference and the classic palette.
// Where a park has no extras the theme colours each collision type:
//   grass, wall, oob, foulLine, back, dirt, pitWall, pit, rough, water, chomp
//
// Palettes are tuned to how each stadium ACTUALLY uses the types
// (measured from the stadium JSONs):
//   Bowser Castle:  floor is mostly `oob`; lava pools are `pit`
//   DK Jungle:      brown dirt patches are `rough`; `dirt` unused
//   Wario Palace:   sand is `dirt`; the green base pads are `grass`
//   Yoshi Park:     surrounding hills are `oob`; fence is `wall`
//   Toy Field:      blue panel floor is `grass`/`oob`; the foul panels are
//                   `pit` (a step lower); their sides are `pitWall`
//
// emissive: collision types rendered as glowing, pulsing surfaces (lava etc.)
// foulMult: brightness multiplier for foul-territory variants of each type
// moundPanels: { color, radius } — repaint the stadium's grass-typed panel
//           triangles within `radius` m of the mound center (see Wario Palace)
// infield:  { mound } — color of the mound cone built for the colours-only look
//           (renderer.js _buildInfield); a painted park shows its own mound
// horizon:  ground color past the collision data (concourse, hills, void),
//           drawn as a huge disc at `horizonY`
// mow:      mowing-stripe contrast on grass (0–1); `mowCell` is the stripe
//           width in stadium units
// lamps:    point lights that cast shadows (towers, torches, spotlights), each
//           with a soft glow sprite of size `glow` (0 for none). Use decay 1 —
//           with the physical decay of 2 the numbers get silly. Only give a
//           lamp a glow where the park has something for it to sit on: a
//           glow with no fixture reads as an orb hanging in the sky.
// stars:    sprinkle stars on the sky
// exposure: tone-mapping exposure
// night:    overrides for the park after dark (the Night toggle; the
//           pre-rendered stills use it when present)
// hide:     [kinds] — collision kinds the park draws some other way and so leaves
//           out (DK Jungle's foul poles are beanstalks from hazards.js).
// paint:    { gain, tint } — how far the baked paint is lifted (the game bakes
//           its lighting in dark; we light the park ourselves), and a tint.
//           `paint: false` ignores the bake and uses the palette.
// props:    colours for the park's hazards and set pieces (hazards.js)
// backdrop: what lies beyond the park — sea: { color, glow } turns the
//           horizon disc into water or (glow) lava; ridges: rings of low-poly
//           peaks; clouds: { count, color, y, radius }
// decals:   flat colored circles drawn on the floor (positions approximate),
//           e.g. Toy Field's HIT/COIN/bonus pads. color 'rainbow' uses a
//           generated radial rainbow texture. No text — colors only.
//
// tools/export_parks.py publishes these themes with the renderer to the frontend.

export const THEMES = {
  'Mario Stadium': {
    surface: 'island',
    label: 'Sunny Island Park',
    skyTop: '#4da3e8', skyBottom: '#cdeefb',
    fog: '#cdeefb', fogDensity: 0.0014,
    hemi: { sky: '#d4eaff', ground: '#b6ccb1', intensity: 1.25 },
    sun: { color: '#fff4dc', intensity: 1.28, position: [-60, 120, -40] },
    lineGlow: '#ffffff',
    palette: {
      grass: '#43a047', dirt: '#c98e54', wall: '#3f5fc4', oob: '#d7dde6',
      foulLine: '#f5f5f0', back: '#aeb8ca', pitWall: '#8a93a4', pit: '#c4cdd9',
      rough: '#3a8c3e', water: '#3fc9d8', chomp: '#e8c84a',
    },
    emissive: { water: '#2fb8d8' },
    foulMult: 0.82,
    // Sand extends under the stands. The water starts beyond the beach.
    horizon: '#5b7f8f', horizonY: -3,
    backdrop: {
      sea: { color: '#2f9fd0' },
      clouds: { count: 16, color: '#ffffff', y: 120, radius: 460, seed: 4 },
    },
    props: { trunk: '#9a7a52', leaf: '#3fa23c' },
    paint: { gain: 1.1 },
    infield: { mound: 0xf48f46 },                    // packed dirt
    mow: 0.08, mowCell: 14,
    exposure: 1.0,
    // The night game: a deep sky, four light towers, the grass lit hot under them.
    night: {
      label: 'Night Game',
      skyTop: '#04071a', skyBottom: '#1a2b62',
      fog: '#0f1a3c', fogDensity: 0.00095,
      hemi: { sky: '#33478c', ground: '#132416', intensity: 0.7 },
      sun: { color: '#8ea6ff', intensity: 0.3, position: [-40, 120, -60] },
      palette: {
        grass: '#3f9a48', dirt: '#b8703f', wall: '#2f57c9', oob: '#6b7486',
        foulLine: '#ffffff', back: '#586173', pitWall: '#515a6b', pit: '#6c7586',
        rough: '#36893f', water: '#3fc9d8', chomp: '#e8c84a',
      },
      horizon: '#151c33',
      backdrop: { sea: { color: '#0d2348' } },
      paint: { gain: 1.6, tint: '#dfe6ff' },
      stars: true,
      exposure: 1.05,
      lamps: [
        { x: -84, y: 46, z: 118, color: '#fff1cf', intensity: 120, decay: 1, glow: 0 },
        { x: 84, y: 46, z: 118, color: '#fff1cf', intensity: 120, decay: 1, glow: 0 },
        { x: -86, y: 44, z: -26, color: '#fff1cf', intensity: 100, decay: 1, glow: 0 },
        { x: 86, y: 44, z: -26, color: '#fff1cf', intensity: 100, decay: 1, glow: 0 },
      ],
    },
  },

  'Bowser Castle': {
    surface: 'castle',
    label: 'Molten Keep',
    skyTop: '#16161e', skyBottom: '#403b42',
    fog: '#40383a', fogDensity: 0.00155,
    // Grey stone under a cold key light, warmed from below by the lava sea.
    hemi: { sky: '#c8cad6', ground: '#aaa69b', intensity: 1.78 },
    sun: { color: '#eeeaf6', intensity: 1.5, position: [70, 110, -80] },
    lineGlow: '#ffd9a0',
    palette: {
      grass: '#8c8b9c', dirt: '#9a98a8', wall: '#8a8468', oob: '#6e6a72',
      foulLine: '#e8d6a8', back: '#6a6660', pitWall: '#4a4050', pit: '#ff5a00',
      rough: '#5a5866', water: '#ff6a10', chomp: '#ffd03f',
    },
    emissive: { pit: '#ff5a08', water: '#ff5a00', chomp: '#ffb300' },
    foulMult: 0.82,
    paint: { gain: 3.3 },
    infield: { mound: 0x8d93a6 },                    // a blue-grey stone disc
    props: { thwomp: '#7f8a92', grate: '#9a6238', rivet: '#4f5258', lava: '#ff6410' },
    // The keep stands in a lava sea, ringed by black rock with lava falls.
    horizonY: -16,
    backdrop: {
      sea: { color: '#e04a08', glow: true },
      ridges: [
        { radius: 225, height: 58, base: '#4e4341', peak: '#948367', count: 32, seed: 11, jag: 0.64, y: -16, emissiveStreaks: { color: '#f57621', every: 4 } },
        { radius: 337, height: 64, base: '#423942', peak: '#6f655b', count: 28, seed: 29, jag: 0.58, y: -16 },
      ],
    },
    exposure: 1.1,
    night: {
      label: 'Championship', championship: true, optIn: true,
      skyTop: '#100d32', skyBottom: '#cf3c31',
      fog: '#362355', fogDensity: 0.00185,
      hemi: { sky: '#839aff', ground: '#b23552', intensity: .82 },
      sun: { color: '#b8d5ff', intensity: 1.32, position: [-60, 105, 50] },
      exposure: 1.07,
      // The five openings light the masonry directly in the surface shader.
      lamps: [],
    },
    // No lamps as such: a low warm light where each pool glows.
    lamps: [
      { x: -42, y: 5, z: 58, color: '#ff7a20', intensity: 9, decay: 1, glow: 0 },
      { x: 42, y: 5, z: 58, color: '#ff7a20', intensity: 9, decay: 1, glow: 0 },
      { x: 0, y: 6, z: 78, color: '#ff7a20', intensity: 9, decay: 1, glow: 0 },
    ],
  },

  'DK Jungle': {
    surface: 'jungle',
    label: 'Volcano Jungle',
    skyTop: '#9fb4bc', skyBottom: '#dde8e6',
    fog: '#bacdd4', fogDensity: 0.0017,
    hemi: { sky: '#ebf1ff', ground: '#998883', intensity: 1.23 },
    sun: { color: '#fff5e6', intensity: 1.48, position: [-70, 90, -40] },
    lineGlow: '#fff8e0',
    palette: {
      grass: '#4a9c3e', dirt: '#6b4a2e', wall: '#7a5b3a', oob: '#4f8a40',
      foulLine: '#e8e3cf', back: '#5e7264', pitWall: '#4f4438', pit: '#56402a',
      rough: '#6b4a2e', water: '#7fc9dd', chomp: '#e0b84a',
    },
    // the river is part of the park's paint (dark water, white where it breaks)
    emissive: {},
    foulMult: 0.78,
    paint: { gain: 3.15 },
    infield: { mound: 0x8a6238 },                    // a barrel head let into the ground
    hide: ['foulLine'],                              // the foul poles are beanstalks (hazards.js), not posts
    // Deep jungle on every side, fading into mist.
    horizon: '#356f48', horizonY: -3.3,
    backdrop: {
      ridges: [
        { radius: 250, height: 51, base: '#1c3d48', peak: '#407474', count: 44, seed: 7, jag: 0.45, y: -30, spread: 0.2 },
        { radius: 400, height: 75, base: '#446572', peak: '#8cabba', count: 36, seed: 19, jag: 0.5, y: -30, spread: 0.2 },
      ],
    },
    mow: 0.03, mowCell: 18,
    exposure: 1.0,
  },

  'Peach Garden': {
    surface: 'garden',
    label: 'Royal Garden',
    skyTop: '#519ad8', skyBottom: '#deefff',
    fog: '#cae4ff', fogDensity: 0.00145,
    hemi: { sky: '#e6f2ff', ground: '#ffebdb', intensity: 1.46 },
    sun: { color: '#fff3de', intensity: 1.28, position: [-46, 112, 4] },
    lineGlow: '#fff4ec',
    palette: {
      grass: '#4fae44', dirt: '#bd6a42', wall: '#9aa6c4', oob: '#c2bdb4',
      foulLine: '#f6efe2', back: '#b4a8c4', pitWall: '#8e8aa8', pit: '#7d96c9',
      rough: '#2f7a38', water: '#6fb8e8', chomp: '#e8cf6a',
    },
    emissive: { water: '#5fb0e0' },
    foulMult: 0.84,
    paint: { gain: 1.75 },
    infield: { mound: 0xd77e56 },                    // terracotta clay
    // The castle lawn, with mountains behind.
    horizon: '#62a843', horizonY: -0.65,
    backdrop: {
      ridges: [
        { radius: 395, height: 89, base: '#527748', peak: '#a2b692', count: 37, seed: 23, jag: .56, y: -11, spread: .57 },
        { radius: 270, height: 61, base: '#417046', peak: '#7aa369', count: 29, seed: 14, jag: .67, y: -10, spread: .5 },
      ],
    },
    mow: 0.05, mowCell: 12,
    exposure: 1.0,
  },

  'Wario Palace': {
    surface: 'palace',
    label: 'Desert Arena',
    skyTop: '#d9a45e', skyBottom: '#f3ddab',
    fog: '#ecd9a8', fogDensity: 0.0018,
    hemi: { sky: '#fff3e2', ground: '#eacdb7', intensity: 1.52 },
    // Cast the palace shadow across the outfield.
    sun: { color: '#ffead0', intensity: 2.24, position: [-44, 102, 103] },
    lineGlow: '#fff0c8',
    palette: {
      grass: '#5fae4a', dirt: '#e6cd8c', wall: '#c9b48e', oob: '#b9a077',
      foulLine: '#f6ead0', back: '#9c8a6c', pitWall: '#8a785c', pit: '#d4b56c',
      rough: '#cfb070', water: '#5fc0c9', chomp: '#e8c34a',
    },
    emissive: {},
    foulMult: 0.8,
    paint: { gain: 1.15 },
    // Open desert: dunes to the horizon.
    horizon: '#c9aa72', horizonY: -30,
    backdrop: {
      ridges: [
        { radius: 330, height: 46, base: '#b89462', peak: '#ecd9a4', count: 30, seed: 13, jag: 0.7, y: -30, spread: 0.5 },
        { radius: 520, height: 80, base: '#c9a878', peak: '#f0dfb4', count: 26, seed: 31, jag: 0.6, y: -30, spread: 0.5 },
      ],
    },
    props: { trunk: '#8a6a45', leaf: '#4fa63f' },
    exposure: 1.0,
    // Wario Palace's mound area: muted purple, breaking from the sandy
    // infield dirt everywhere else uses. infield.mound recolors the built
    // dirt cone/rubber (_buildInfield); moundPanels repaints the stadium's
    // OWN zig-zag panel geometry ringing the mound — grass-typed collision
    // triangles within `radius` m of the mound center (stadium.js). The
    // green base pads share that collision type ~19 m out and keep the
    // palette color (the mound panel cluster ends ~11 m out, the pads start
    // ~16 m out, so radius 13 splits them cleanly).
    infield: { mound: 0x6f5478 },
    moundPanels: { color: '#7c5a86', radius: 13 },
  },

  'Yoshi Park': {
    surface: 'meadow',
    label: 'Picture-Book Meadow',
    skyTop: '#3f8fe0', skyBottom: '#bfe8f8',
    fog: '#cfeaf4', fogDensity: 0.0011,
    hemi: { sky: '#d8ecff', ground: '#5fa848', intensity: 0.7 },
    sun: { color: '#fff8e0', intensity: 1.7, position: [-50, 110, -50] },
    lineGlow: '#ffffff',
    palette: {
      grass: '#5cc24f', dirt: '#d8b878', wall: '#d9cdb0', oob: '#62b84a',
      foulLine: '#ffffff', back: '#c9aa6e', pitWall: '#8a9c8a', pit: '#b4c4b4',
      rough: '#4aa040', water: '#3fa9e8', chomp: '#e8c84a',
    },
    emissive: { water: '#3fa0e0' },
    foulMult: 0.86,
    paint: { gain: 1.05 },
    infield: { mound: 0xc3a26a },                    // pale dirt
    // A green island in a blue sea.
    horizon: '#5cb44a', horizonY: -14,
    backdrop: {
      sea: { color: '#2f7fe0' },
      ridges: [{ radius: 330, height: 40, base: '#3f9a3c', peak: '#7fd45a', count: 22, seed: 17, jag: 0.8, y: -14, spread: 0.6 }],
      clouds: { count: 18, color: '#ffffff', y: 110, radius: 440, seed: 2 },
    },
    mow: 0.05, mowCell: 16,
    exposure: 1.0,
  },

  'Toy Field': {
    surface: 'toy',
    label: 'Midnight Toy Box',
    skyTop: '#040407', skyBottom: '#0b1026',
    fog: '#070910', fogDensity: 0.00075,
    hemi: { sky: '#3a4a7a', ground: '#0a0c18', intensity: 0.85 },
    sun: { color: '#cfe0ff', intensity: 1.3, position: [0, 130, -40] },
    lineGlow: '#ffffff',
    palette: {
      grass: '#2a4fae', dirt: '#33549f', wall: '#2f55b8', oob: '#22408c',
      foulLine: '#e8e8f0', back: '#28448f',
      // the foul-territory panels sit a step lower than the floor
      pit: '#213f96', pitWall: '#2f55b8',
      rough: '#2a4fae', water: '#3fa9e8', chomp: '#e8c84a',
    },
    emissive: {},
    foulMult: 0.92,
    paint: { gain: 1.7 },
    infield: { mound: 0x2038b0 },                    // the board itself, ringed in grey
    horizon: '#020208', horizonY: -16,
    exposure: 1.1,
    lamps: [
      { x: -70, y: 70, z: 128, color: '#e6efff', intensity: 40, decay: 1, glow: 0 },
      { x: 70, y: 70, z: 128, color: '#e6efff', intensity: 40, decay: 1, glow: 0 },
      { x: -84, y: 62, z: 30, color: '#e6efff', intensity: 32, decay: 1, glow: 0 },
      { x: 84, y: 62, z: 30, color: '#e6efff', intensity: 32, decay: 1, glow: 0 },
    ],
  },
};

export const COLLISION_TYPE_KEYS = {
  0x01: 'grass', 0x02: 'wall', 0x03: 'oob', 0x04: 'foulLine', 0x05: 'back',
  0x06: 'dirt', 0x07: 'pitWall', 0x08: 'pit', 0x09: 'rough', 0x0A: 'water',
  0x0B: 'chomp',
};

const FALLBACK = THEMES['Mario Stadium'];

export function getTheme(stadiumName, night = false) {
  const theme = THEMES[stadiumName] || FALLBACK;
  return night && theme.night ? { ...theme, ...theme.night } : theme;
}

export function hasNight(stadiumName) {
  return !!(THEMES[stadiumName] || FALLBACK).night;
}

/** Stills keep their usual lighting unless explicitly overridden. */
export function renderAtNight(stadiumName) {
  const night = getTheme(stadiumName).night;
  return !!night && !night.optIn;
}

export function getRenderTheme(stadiumName, night = renderAtNight(stadiumName)) {
  return getTheme(stadiumName, night);
}

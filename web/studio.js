import { buildArchipelago, destinations, DETAIL_LIMIT, WORLD_DISTANCE } from './archipelago.js';
import { positionVolcano } from './jungle.js';
import { positionPalace } from './garden.js';
import { positionVillage } from './meadow.js';
import { MathUtils } from 'three';
import { HitRenderer } from './renderer.js';
import { RENDER_CAMERA } from './stadium.js';
import { hasNight, getTheme } from './themes.js';

const $ = (id) => document.getElementById(id);
const cameras = {
  Draft: RENDER_CAMERA,
  // Reference viewer camera, converted from the editor to Rio world axes.
  'Game view': { position: [-20.14, 28.78, -59.16], target: [2.05, 0, 45.78], fov: 37.22 },
  Coast: { position: [140, 168, -260], target: [0, 6, 32], fov: 52 },
  Region: { position: [0, 795, -445], target: [0, 0, 42], fov: 44 },
  World: { position: [0, 0, 42 - WORLD_DISTANCE], target: [0, 0, 42], fov: 44 },
  Infield: { position: [0, 65, 19.99], target: [0, 0, 20], fov: 50 },
  Plate: { position: [0, 4, -9], target: [0, 7, 60], fov: 65 },
  Outfield: { position: [-34, 12, 65], target: [0, 4, 20], fov: 62 },
  Overhead: { position: [0, 171, 39.99], target: [0, 0, 40], fov: 51 },
};
let hr,
  seq = 0,
  frame;
let map, loadingMap, loadingModels, flight, pendingPark;
const places = new Map();
function distance() {
  return hr.camera.position.distanceTo(hr.controls.target);
}
function travel(out, park) {
  if (!hr) return;
  pendingPark = park;
  const end = out ? WORLD_DISTANCE : Math.hypot(80, 142);
  const start = distance();
  if (!out && start >= 1150) {
    const a = Math.atan2(80, 142);
    hr.controls.target.set(0, 0, 42);
    hr.camera.fov = 44;
    hr.camera.position.set(0, Math.sin(a) * start, 42 - Math.cos(a) * start);
    hr.camera.updateProjectionMatrix();
    hr.controls.update();
  }
  flight = {
    start,
    end,
    begin: performance.now(),
    ms: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.abs(Math.log(end / start)) * 430,
  };
  requestDraw();
}
function advance(now) {
  if (!flight) return;
  const { start, end, begin, ms } = flight;
  const t = ms ? Math.max(0, Math.min(1, (now - begin) / ms)) : 1;
  const d = start * Math.pow(end / start, t * t * (3 - 2 * t));
  hr.camera.position.sub(hr.controls.target).setLength(d).add(hr.controls.target);
  if (t < 1) {
    requestDraw();
    return;
  }
  flight = null;
  if (pendingPark) {
    const name = pendingPark;
    pendingPark = null;
    $('park').value = name;
    $('shot').value = 'World';
    refresh(true);
  } else if (end === WORLD_DISTANCE) {
    $('shot').value = 'World';
  } else {
    $('shot').value = 'Draft';
    aim(cameras.Draft);
  }
}
function stop() {
  flight = null;
  pendingPark = null;
}
function visit(name) {
  if (flight) return;
  if (name === hr.currentStadiumName) travel(false);
  else travel(true, name);
}
function placeButtons(active) {
  for (const [name, button] of places) {
    const p = map.project(name, true);
    button.hidden = Math.abs(p.x) > 0.97 || p.y < -0.99 || p.y > 0.9;
    button.style.left = (p.x + 1) * 50 + '%';
    button.style.top = (1 - p.y) * 50 + '%';
    button.setAttribute('aria-current', name === active);
  }
}
function explore(time) {
  const d = distance();
  // Keep the centimetre-thick SVG inlays and Toy Field buttons separated
  // in the depth buffer. Both the field and map camera use this frustum.
  const near = Math.max(0.5, d * (0.035 + 0.145 * MathUtils.smoothstep(d, 160, 640)));
  if (hr.camera.near !== near) {
    hr.camera.near = near;
    hr.camera.updateProjectionMatrix();
  }
  const active = hr.currentStadiumName;
  // The atlas takes over the framing at altitude. Avoid changing the unseen
  // field angle while panning or clicking a destination there.
  hr.controls.enableRotate = hr.controls.enablePan = !hr.explore || d < 1150;
  const enabled = hr.explore && destinations[active];
  const mario = active === 'Mario Stadium';
  const island = mario || active === 'Yoshi Park';
  const wide = enabled && (island || d > 175);
  $('world').disabled = !enabled;
  const label = d > 1450 ? 'Back to field' : 'World map';
  if ($('world').textContent !== label) $('world').textContent = label;
  $('places').hidden = !wide || !map?.ready || d < 1700 || !!flight;
  if (map) map.group.visible = false;
  hr.world.visible = true;
  const theme = getTheme(active, hr.night);
  if (hr.scene.fog) hr.scene.fog.density = theme.fogDensity;
  if (!enabled) return hr.camera;
  if (wide && !map && !loadingMap) {
    const owner = hr;
    loadingMap = buildArchipelago()
      .then((result) => {
        if (owner !== hr) {
          result.dispose();
          return;
        }
        map = result;
        hr.scene.add(map.group);
        requestDraw();
      })
      .catch((error) => {
        console.error(error);
        $('stats').value = 'Map unavailable';
      });
  }
  const show = wide && map;
  if (show && d > 175 && !loadingModels)
    loadingModels = map.loadModels().then(requestDraw).catch(console.error);
  for (const part of hr._stadiumBuild.group.children) {
    if (part.name === 'horizon') {
      // Keep the cached shadow receiver under the stands when the
      // continuous world beach replaces the original horizon material.
      if (active === 'Yoshi Park') {
        part.visible = !show;
      } else if (mario) {
        part.material.visible = !show;
        part.position.y = show ? -0.6 : -3;
      } else {
        part.visible = !show || d < 390;
        part.position.y = theme.horizonY - (show ? 120 * MathUtils.smoothstep(d, 180, 390) : 0);
      }
    }
    if (part.name === 'jungle-canopy') {
      // Withdraw the flat canopy before the overhead view exposes its rim.
      part.visible = d < 212;
      part.position.y = -58 * MathUtils.smoothstep(d, 141, 212);
    } else if (part.name === 'ridge' || part.name === 'clouds') {
      part.visible = !show || (!island && d < 390);
      part.position.y = show ? -380 * MathUtils.smoothstep(d, 200, 390) : 0;
    }
  }
  const volcano = hr._stadiumBuild.volcano;
  if (volcano) positionVolcano(volcano, d);
  const palace = hr._stadiumBuild.palace;
  if (palace) positionPalace(palace, d);
  const village = hr._stadiumBuild.village;
  if (village) positionVillage(village.tower, village.house, d);
  if (!show) return hr.camera;
  hr.scene.fog.density = theme.fogDensity * Math.min(1, 190 / d);
  hr.world.visible = d < DETAIL_LIMIT || !map.ready;
  const camera = map.update({
    source: hr.camera,
    focus: hr.controls.target,
    name: active,
    distance: d,
    night: hr.night && mario,
    time,
  });
  map.group.updateMatrixWorld();
  if (!$('places').hidden) placeButtons(active);
  return camera;
}
function pose() {
  return { position: hr.camera.position.toArray(), target: hr.controls.target.toArray(), fov: hr.camera.fov };
}
function aim(view) {
  hr.camera.position.set(...view.position);
  hr.camera.fov = view.fov;
  hr.camera.updateProjectionMatrix();
  hr.controls.target.set(...view.target);
  hr.controls.update();
  requestDraw();
}
function requestDraw() {
  if (!frame) frame = requestAnimationFrame(draw);
}
// Studio has no live ball. Rehearse two actual PyRio hits, one to each
// corner, on a loop. Only the preview requests these demonstration events.
let castleDemo;
function previewCastle(now) {
  if (!castleDemo || castleDemo.owner !== hr._hazards) {
    const demo = { owner: hr._hazards, start: null };
    castleDemo = demo;
    Promise.all(
      [1330, 735].map(async (heading, i) => {
        const response = await fetch('/api/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            stadium: 'Bowser Castle',
            show_one_hit: true,
            override_horizontal_angle: heading,
            override_vertical_angle: 190,
            override_power: 160,
            hazard_seed: i ? 4 : 3,
          }),
        });
        const path = (await response.json()).paths[0];
        return path.events
          .filter((e) => e.what === 'thwomp')
          .map((e) => ({ ...e, frame: e.frame + i * 300 - 50 }));
      }),
    )
      .then((events) => {
        if (demo === castleDemo) {
          demo.owner.setEvents(events.flat());
          demo.ready = true;
        }
      })
      .catch((error) => {
        console.warn('Castle preview hits unavailable', error);
        demo.ready = true; // Still show ambient fire when the sim is offline.
      });
  }
  if (!castleDemo.ready) return null;
  castleDemo.start ??= now;
  return Math.floor((now - castleDemo.start) * 0.06);
}
function draw(now) {
  frame = null;
  if (document.hidden || !hr) return;
  advance(now);
  const moving = $('motion').checked;
  if (moving) requestDraw();
  if ((moving || flight) && hr.broadcast && now - hr._lastFrame < 32) return;
  const t = moving ? now : 0;
  const camera = explore(t);
  const demo = moving && hr.currentStadiumName === 'Bowser Castle' && distance() < 180 && !flight;
  if (!demo && castleDemo) castleDemo.start = null;
  // Repeat the two hits without popping airborne fireballs at the loop boundary.
  const tick = demo ? previewCastle(t) : null;
  if (hr.world.visible) hr._hazards?.update(t, tick == null ? null : tick % 600, tick);
  hr.renderer.toneMappingExposure =
    Number($('light').value) * (getTheme($('park').value, $('night').checked).exposure ?? 1);
  hr._renderFrame(t, moving && hr.world.visible, camera);
  if (map?.group.visible) map.composite(hr.renderer, hr.currentStadiumName, distance());
  hr._lastFrame = now;
  const { calls, triangles } = hr.renderer.info.render;
  $('stats').value = calls + ' draws · ' + triangles.toLocaleString() + ' triangles';
}
async function load(arrive) {
  const id = ++seq,
    name = $('park').value,
    look = $('look').value;
  $('night').disabled = !hasNight(name);
  $('night').checked = nightParks.has(name);
  $('nightLabel').textContent = name === 'Bowser Castle' ? 'Championship' : 'Night';
  $('stats').value = 'Loading';
  const response = await fetch(
    '/api/stadium/' + encodeURIComponent(name) + (look === 'paint' ? '?paint=1' : ''),
  );
  if (!response.ok) throw Error('Stadium unavailable');
  const data = await response.json();
  if (id !== seq) return;
  const preserve = hr && (look === 'studio' || distance() < 900);
  const gameView = $('shot').value === 'Game view';
  const view = arrive ? cameras.World : gameView ? gameCamera(name) : preserve ? pose() : cameras.Draft;
  for (const option of $('shot').options)
    if (['World', 'Region'].includes(option.value)) option.disabled = look !== 'studio';
  if (look !== 'studio' && ['World', 'Region'].includes($('shot').value)) $('shot').value = 'Draft';
  if (!hr || hr.broadcast !== $('budget').checked) {
    map?.dispose();
    map = null;
    loadingMap = null;
    loadingModels = null;
    hr?.dispose();
    hr = new HitRenderer({
      viewport: $('viewport'),
      labels: $('labels'),
      autoRender: false,
      broadcast: $('budget').checked,
    });
    hr.controls.minDistance = 2;
    hr.controls.maxPolarAngle = Math.PI / 2 - 0.035;
    hr.controls.maxDistance = WORLD_DISTANCE;
    hr.controls.zoomSpeed = 1.65;
    hr.controls.addEventListener('start', stop);
    hr.controls.enableDamping = false;
    hr.controls.addEventListener('change', requestDraw);
  }
  hr.viewMode = look === 'debug' ? 'debug' : 'stream';
  hr.classic = look === 'classic';
  hr.paint = look === 'paint';
  hr.night = $('night').checked;
  hr.explore = look === 'studio';
  castleDemo = null;
  hr.setStadium(name, data);
  aim(view);
  await hr._stadiumBuild?.ready;
  if (id !== seq) return;
  if (frame) cancelAnimationFrame(frame);
  draw(performance.now());
  document.body.dataset.ready = name + '/' + look;
  if (arrive) travel(false);
  else if (id === 1 && location.hash === '#world') travel(true);
}
function refresh(arrive = false) {
  stop();
  delete document.body.dataset.ready;
  load(arrive === true).catch((error) => {
    $('stats').value = error.message;
    console.error(error);
  });
}
const { stadiums, default: initial } = await (await fetch('/api/stadiums')).json();
for (const name of stadiums) {
  $('park').add(new Option(name, name));
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => visit(name);
  $('places').append(button);
  places.set(name, button);
}
$('world').onclick = () => {
  stop();
  travel(distance() <= 1450);
};
// Keep trackpad zoom continuous when a label comes under the pointer.
$('places').addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    hr.renderer.domElement.dispatchEvent(new WheelEvent('wheel', event));
  },
  { passive: false },
);
let pressed;
$('viewport').addEventListener('pointerdown', (e) => {
  pressed = [e.clientX, e.clientY];
});
$('viewport').addEventListener('click', (e) => {
  if (
    !pressed ||
    $('places').hidden ||
    e.target.tagName !== 'CANVAS' ||
    Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) > 5
  )
    return;
  const rect = $('viewport').getBoundingClientRect();
  // Include the landmark rising above each diamond. Measure to the
  // segment from the field centre to the label tip in screen pixels.
  let closest;
  let best = Math.max(16, (Math.min(rect.height, rect.width / 1.24) * 210) / distance());
  for (const name of places.keys()) {
    const p = map.project(name);
    const dx = e.clientX - rect.x - ((p.x + 1) * rect.width) / 2;
    const dy = e.clientY - rect.y - ((1 - p.y) * rect.height) / 2;
    const { x, y } = p;
    const tip = map.project(name, true);
    const u = ((tip.x - x) * rect.width) / 2,
      v = ((y - tip.y) * rect.height) / 2;
    const t = MathUtils.clamp((dx * u + dy * v) / Math.max(1, u * u + v * v), 0, 1);
    const gap = Math.hypot(dx - t * u, dy - t * v);
    if (gap < best) {
      closest = name;
      best = gap;
    }
  }
  if (closest) visit(closest);
});
function gameCamera(name) {
  if (name === 'Bowser Castle') return { position: [0, 44, -57], target: [0, 9, 45], fov: 51 };
  if (name === 'Wario Palace') return { position: [1, 57, -63], target: [0, 15, 48], fov: 53 };
  if (name === 'DK Jungle')
    return { position: [-13.168, 18.936, -43.002], target: [6.874, 6.288, 45], fov: 39.606 };
  return name === 'Peach Garden'
    ? { position: [0, 47, -54], target: [0, 8, 42], fov: 55 }
    : cameras['Game view'];
}
const params = new URLSearchParams(location.search);
const park = params.get('park');
$('park').value = stadiums.includes(park) ? park : initial;
$('motion').checked = params.get('motion') === '1';
if (params.get('shot') === 'Game view') $('shot').value = 'Game view';
const nightParks = new Set();
if (params.get('night') === '1' && hasNight($('park').value)) nightParks.add($('park').value);
$('night').onchange = () => {
  if ($('night').checked) nightParks.add($('park').value);
  else nightParks.delete($('park').value);
  refresh();
};
for (const id of ['park', 'look', 'budget']) $(id).onchange = refresh;
$('shot').onchange = () => {
  stop();
  if ($('shot').value === 'World') travel(true);
  else if ($('shot').value === 'Game view') aim(gameCamera(hr.currentStadiumName));
  else aim(cameras[$('shot').value]);
};
$('light').oninput = $('motion').onchange = requestDraw;
$('save').onclick = () => (localStorage.rioStudioCamera = JSON.stringify(pose()));
$('recall').onclick = () => {
  stop();
  aim(JSON.parse(localStorage.rioStudioCamera || 'null') || cameras.Draft);
};
document.addEventListener('visibilitychange', requestDraw);
new ResizeObserver(() => {
  hr?.resize();
  requestDraw();
}).observe($('viewport'));
refresh();

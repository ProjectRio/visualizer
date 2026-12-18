import { HitRenderer } from './renderer.js';
import { RENDER_CAMERA } from './stadium.js';
import { hasNight, getTheme } from './themes.js';

const $ = (id) => document.getElementById(id);
const cameras = {
  Draft: RENDER_CAMERA,
  Coast: { position: [140, 168, -260], target: [0, 6, 32], fov: 52 },
  Infield: { position: [0, 65, 19.99], target: [0, 0, 20], fov: 50 },
  Plate: { position: [0, 4, -9], target: [0, 7, 60], fov: 65 },
  Outfield: { position: [-34, 12, 65], target: [0, 4, 20], fov: 62 },
  Overhead: { position: [0, 171, 39.99], target: [0, 0, 40], fov: 51 },
};
let hr,
  seq = 0,
  frame;
function pose() {
  return { position: hr.camera.position.toArray(), target: hr.controls.target.toArray(), fov: hr.camera.fov };
}
function aim(view) {
  hr.camera.position.set(...view.position);
  hr.camera.fov = view.fov;
  hr.camera.near = 0.5;
  hr.camera.updateProjectionMatrix();
  hr.controls.target.set(...view.target);
  hr.controls.update();
  requestDraw();
}
function requestDraw() {
  if (!frame) frame = requestAnimationFrame(draw);
}
function draw(now) {
  frame = null;
  if (document.hidden || !hr) return;
  const moving = $('motion').checked;
  if (moving) requestDraw();
  if (moving && hr.broadcast && now - hr._lastFrame < 32) return;
  const t = moving ? now : 0;
  hr._hazards?.update(t);
  hr.renderer.toneMappingExposure =
    Number($('light').value) * (getTheme($('park').value, $('night').checked).exposure ?? 1);
  hr._renderFrame(t, moving);
  hr._lastFrame = now;
  const { calls, triangles } = hr.renderer.info.render;
  $('stats').value = calls + ' draws · ' + triangles.toLocaleString() + ' triangles';
}
async function load() {
  const id = ++seq,
    name = $('park').value,
    look = $('look').value;
  $('night').disabled = !hasNight(name);
  $('stats').value = 'Loading';
  const response = await fetch(
    '/api/stadium/' + encodeURIComponent(name) + (look === 'paint' ? '?paint=1' : ''),
  );
  if (!response.ok) throw Error('Stadium unavailable');
  const data = await response.json();
  if (id !== seq) return;
  const view = hr ? pose() : cameras.Draft;
  if (!hr || hr.broadcast !== $('budget').checked) {
    hr?.dispose();
    hr = new HitRenderer({
      viewport: $('viewport'),
      labels: $('labels'),
      autoRender: false,
      broadcast: $('budget').checked,
    });
    hr.controls.enableDamping = false;
    hr.controls.addEventListener('change', requestDraw);
  }
  hr.viewMode = look === 'debug' ? 'debug' : 'stream';
  hr.classic = look === 'classic';
  hr.paint = look === 'paint';
  hr.night = $('night').checked;
  hr.setStadium(name, data);
  aim(view);
  await hr._stadiumBuild?.ready;
  if (id !== seq) return;
  if (frame) cancelAnimationFrame(frame);
  draw(performance.now());
  document.body.dataset.ready = name + '/' + look;
}
function refresh() {
  delete document.body.dataset.ready;
  load().catch((error) => {
    $('stats').value = error.message;
    console.error(error);
  });
}
const { stadiums, default: initial } = await (await fetch('/api/stadiums')).json();
for (const name of stadiums) $('park').add(new Option(name, name));
$('park').value = initial;
for (const id of ['park', 'look', 'night', 'budget']) $(id).onchange = refresh;
$('shot').onchange = () => aim(cameras[$('shot').value]);
$('light').oninput = $('motion').onchange = requestDraw;
$('save').onclick = () => (localStorage.rioStudioCamera = JSON.stringify(pose()));
$('recall').onclick = () => aim(JSON.parse(localStorage.rioStudioCamera || 'null') || cameras.Draft);
document.addEventListener('visibilitychange', requestDraw);
new ResizeObserver(() => {
  hr?.resize();
  requestDraw();
}).observe($('viewport'));
refresh();

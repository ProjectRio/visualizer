import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { restoreMaskedLayers, polishedTextures } from './maskedLayers.js';
import { prepare } from './materials.js';

const $ = (id) => document.getElementById(id);
const shots = {
  'Game view': [[20.14, 28.78, 59.16], [-2.05, 0, -45.78], 37.22],
  Draft: [[0, 80, 100], [0, 0, -42], 44],
  Plate: [[0, 4, 9], [0, 7, -60], 65],
  Outfield: [[34, 12, -65], [0, 4, -20], 62],
  Overhead: [[0, 171, -39.99], [0, 0, -40], 51],
  Infield: [[0, 65, -19.99], [0, 0, -20], 50],
  'Field plan': [[0, 180, -40], [0, 0, -40], 148],
  'Diamond plan': [[0, 100, -20], [0, 0, -20], 60],
};
const canvas = document.querySelector('canvas'),
  stage = canvas.parentElement;
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
const scene = new T.Scene();
scene.background = new T.Color('#84bfea');
const loader = new GLTFLoader().register(() => ({ name: 'C3MaskedLayers', afterRoot: restoreMaskedLayers }));
const params = new URLSearchParams(location.search);
const parks = await (await fetch('/parks')).json();
for (const p of parks) $('park').add(new Option(p.name, p.id));
for (const name of Object.keys(shots)) $('shot').add(new Option(name, name));
$('shot').add(new Option('Custom', 'Custom'));
$('shot').lastElementChild.disabled = true;
$('park').value = parks.find((p) => p.id === Number(params.get('park')))?.id ?? 15;
$('props').checked = params.get('props') !== '0';
$('ratio').selectedIndex = Math.max(0, Math.min(3, Number(params.get('ratio')) || 0));
let camera, controls, model, span, raf;
function draw() {
  raf = 0;
  const aspect = Number($('ratio').value);
  const h = Math.min(stage.clientHeight, stage.clientWidth / aspect);
  canvas.style.height = h + 'px';
  canvas.style.width = h * aspect + 'px';
  const scale = Math.min(devicePixelRatio, 2);
  const width = Math.round(h * aspect * scale),
    height = Math.round(h * scale);
  if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
  if (camera.isOrthographicCamera) {
    const half = span / 2;
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
  } else {
    camera.aspect = aspect;
    const distance = camera.position.distanceTo(controls.target);
    camera.near = Math.max(
      T.MathUtils.clamp(distance / 120, 0.04, 2),
      (distance * Number($('cut').value)) / 100,
    );
  }
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  $('pose').textContent = 'Eye ' + coords(camera.position) + '   →   ' + coords(controls.target);
}
function requestDraw() {
  if (!raf) raf = requestAnimationFrame(draw);
}
function coords(v) {
  return [v.x, v.y, -v.z].map((x) => x.toFixed(1)).join(', ');
}
function updateLens() {
  $('cut').disabled = $('fov').disabled = camera.isOrthographicCamera;
  $('degrees').textContent = camera.isOrthographicCamera ? 'Parallel' : camera.fov.toFixed(1) + '°';
}
function pose([eye, at, fov, zoom = 1], ortho) {
  controls?.dispose();
  span = fov;
  camera = ortho
    ? new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000)
    : new T.PerspectiveCamera(fov, 1, 0.1, 4000);
  if (ortho) camera.up.set(0, 0, -1);
  camera.zoom = zoom;
  camera.position.set(...eye);
  controls = new OrbitControls(camera, canvas);
  controls.target.set(...at);
  controls.minDistance = 1;
  controls.maxDistance = 650;
  controls.minZoom = 0.25;
  controls.maxZoom = 60;
  controls.enableRotate = !ortho;
  controls.update();
  controls.addEventListener('change', () => {
    $('shot').value = 'Custom';
    requestDraw();
  });
  if (!ortho) $('fov').value = fov;
  updateLens();
  requestDraw();
}
$('shot').onchange = () => {
  const name = $('shot').value;
  // Clear the castle towers and Peach's royal box behind home plate.
  let view = shots[name];
  if (name === 'Game view') {
    if ($('park').value === '11') view = [[0, 44, 57], [0, 9, -45], 51];
    if ($('park').value === '14') view = [[-1, 57, 63], [0, 15, -48], 53];
    if ($('park').value === '17') view = [[0, 47, 54], [0, 8, -42], 55];
  }
  pose(view, name.endsWith('plan'));
};
$('fov').oninput = () => {
  camera.fov = Number($('fov').value);
  $('shot').value = 'Custom';
  updateLens();
  requestDraw();
};
$('ratio').onchange = requestDraw;
$('cut').value = params.get('cut') || 0;
$('cut').oninput = requestDraw;
canvas.ondblclick = (e) => {
  if (!model) return;
  const r = canvas.getBoundingClientRect(),
    ray = new T.Raycaster();
  ray.setFromCamera(
    new T.Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
    camera,
  );
  const hit = ray
    .intersectObjects(model.children.filter((o) => o.visible && o.name !== 'sky'))
    .find((h) => h.object.visible);
  if (!hit) return;
  if (camera.isOrthographicCamera) camera.position.add(hit.point.clone().sub(controls.target));
  controls.target.copy(hit.point);
  controls.update();
};
new ResizeObserver(requestDraw).observe(stage);
function setProps() {
  for (const child of model.children) if (child.name === 'prop') child.visible = $('props').checked;
  requestDraw();
}
$('props').onchange = setProps;
function dispose(root) {
  const resources = new Set();
  root.traverse((m) => {
    if (m.isMesh) {
      resources.add(m.geometry);
      resources.add(m.material);
      for (const texture of polishedTextures(m.material)) resources.add(texture);
      if (m.material.map) resources.add(m.material.map);
      if (m.material.alphaMap) resources.add(m.material.alphaMap);
    }
  });
  for (const r of resources) {
    r.image?.close?.();
    r.dispose();
  }
}
async function load() {
  const park = parks.find((p) => p.id === Number($('park').value));
  delete document.body.dataset.ready;
  $('status').textContent = 'Loading ' + park.name + '…';
  $('park').disabled = $('save').disabled = $('props').disabled = true;
  const group = new T.Group();
  try {
    const parts = await Promise.all(
      park.parts.map(async (part) => {
        const { scene: root } = await loader.loadAsync(part.url);
        prepare(root, park.id, part.kind, part.url);
        const holder = new T.Group();
        holder.name = part.kind;
        if (part.instances?.length) {
          for (const { pos, rot, scale = [1, 1, 1], tint } of part.instances) {
            const instance = root.clone();
            instance.position.set(...pos);
            instance.rotation.y = T.MathUtils.degToRad(rot);
            instance.scale.set(...scale);
            // sta_c3.c, parkPlant_resetTransform and parkPlant_resetScale.
            if (park.id === 15 && part.kind === 'prop') {
              instance.scale.multiplyScalar(0.2);
              instance.position.y -= 0.24;
            }
            if (tint)
              instance.traverse((m) => {
                if (m.material?.name === 'tex4') {
                  m.material = m.material.clone();
                  m.material.color.set(tint);
                }
              });
            holder.add(instance);
          }
        } else holder.add(root);
        return holder;
      }),
    );
    group.add(...parts);
    if (model) {
      scene.remove(model);
      dispose(model);
    }
    model = group;
    scene.add(model);
    scene.background.set(park.id === 20 ? '#02051a' : '#84bfea');
    setProps();
    draw();
    document.body.dataset.ready = park.id;
    $('status').textContent = '';
    $('save').disabled = $('props').disabled = false;
  } catch (e) {
    $('status').textContent = e.message;
    console.error(e);
  } finally {
    $('park').disabled = false;
  }
}
$('park').onchange = () => {
  if ($('shot').value === 'Game view') $('shot').onchange();
  return load();
};
$('copy').onclick = async () => {
  const url = new URL(location.href);
  const view = [
    ...camera.position,
    ...controls.target,
    camera.isOrthographicCamera ? span : camera.fov,
    camera.zoom,
    camera.isOrthographicCamera ? 1 : 0,
  ];
  url.search = new URLSearchParams({
    park: $('park').value,
    ratio: $('ratio').selectedIndex,
    props: Number($('props').checked),
    cut: $('cut').value,
    view: view.map((x) => +x.toFixed(6)).join(','),
  });
  await navigator.clipboard.writeText(url.href);
  $('copy').textContent = 'Copied';
  setTimeout(() => ($('copy').textContent = 'Copy view link'), 1200);
};
$('save').onclick = () => {
  const w = 2449,
    h = Math.round(w / Number($('ratio').value));
  renderer.setSize(w, h, false);
  renderer.render(scene, camera);
  canvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = $('park').selectedOptions[0].text + ' - ' + $('shot').value + '.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  requestDraw();
};
const v = params.get('view')?.split(',').map(Number);
if (v?.length === 9 && v.every(Number.isFinite) && v[6] > 0 && v[7] > 0) {
  $('shot').value = 'Custom';
  pose([v.slice(0, 3), v.slice(3, 6), v[6], v[7]], Boolean(v[8]));
} else {
  if (Object.hasOwn(shots, params.get('shot'))) $('shot').value = params.get('shot');
  $('shot').onchange();
}
await load();

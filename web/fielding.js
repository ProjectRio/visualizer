// fielding.js: demos of fielders jumping, wall jumping, clambering and diving.
//
// The server (rio_visualizer/fielding.py, on pyrio's port of the game's
// fielding code) returns each fielder's position on every frame. This page only
// draws them, on the park HitRenderer draws, so nothing here knows a game rule.
// All frames are the game's own, 60 a second.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { buildControls } from './controls.js';
import { HitRenderer } from './renderer.js';

const $ = (id) => document.getElementById(id);
const COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500'];
const FPS = 60;
const DIVE_TILT_FRAMES = 14;   // the body tips over this long before the ball gets there
const HIT_SECTIONS = ['Matchup', 'Swing', 'Pitch & contact position', 'RNG & overrides'];
const POSITIONS = [[0, 'P'], [1, 'C'], [2, '1B'], [3, '2B'], [4, '3B'], [5, 'SS'], [6, 'LF'], [7, 'CF'], [8, 'RF']];

const MOVES = [['jump', 'Jump'], ['wall', 'Wall jump'], ['dive', 'Dive'], ['throw', 'Throw'], ['hit', 'Catch a hit']];
const state = {
  move: 'jump', stadium: null, measure: 'press', pace: 'jogging', position: 7,
  characters: [{ id: 0, starred: false }, { id: 1, starred: false }, { id: 2, starred: false }],
  ball_type: 'fly', aim: 'limit', dive_frames: 35, liner_height: 1, distance: 6,
  wall_distance: 4, approach: 0, wall_frames: 35, wall_angle: 0, ball_height: 6,
  frames_jump: 90, frames_dive: 110, frames_wall: 230,
  throw_from: 5, base: 1, by: 'throw', flick: 'none', chemistry: 'none', runner: 'yes', receiver: 0,
  hit_position: 'auto', hit: { hit_type: 1, charge_up: 1 },
};
const show = { zone: true, rings: true, trails: true };

try {
  Object.assign(state, JSON.parse(decodeURIComponent(location.hash.slice(1)) || '{}'));
} catch { /* a mangled link: start from the defaults */ }

const renderer = new HitRenderer({ viewport: $('viewport'), labels: $('labels'), orbit: true });
const stage = new THREE.Group();
renderer.world.add(stage);
new ResizeObserver(() => renderer.resize()).observe($('viewport'));

let characters = [];
let roster = [];
let stadiums = [];
let sceneData = null;
let drawn = [];         // per actor, what moves
let frame = 0;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let speed = 1;
let framedFor = null;   // the setup the camera was last placed for

// ------------------------------------------------------------ small helpers

function el(tag, props = {}, ...children) {
  const { style, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (style) for (const [k, v] of Object.entries(style)) e.style.setProperty(k, v);
  e.append(...children);
  return e;
}

function segmented(options, current, onPick, label) {
  const row = el('div', { className: options.length > 6 ? 'btnrow many' : 'btnrow', role: 'group', ariaLabel: label });
  for (const [value, text] of options) {
    const b = el('button', { type: 'button', textContent: text, className: value === current ? 'seg on' : 'seg', ariaPressed: String(value === current) });
    b.addEventListener('click', () => onPick(value));
    row.append(b);
  }
  return row;
}

// ------------------------------------------------------------ options

const PRESS = (s) => s.measure === 'press';
const CONTACT = (s) => s.measure === 'contact';
const OPTIONS = [
  { key: 'measure', label: 'Measure from', moves: ['jump', 'dive', 'wall'], options: [['press', 'The A press'], ['contact', 'Contact']] },
  { key: 'ball_type', label: 'Ball', moves: ['dive'], when: PRESS, options: [['fly', 'Fly ball'], ['liner', 'Line drive']] },
  { key: 'pace', label: 'When A is pressed, the fielder is', moves: ['jump', 'dive'], when: PRESS, options: [['standing', 'Standing'], ['jogging', 'Jogging'], ['sprinting', 'Sprinting']] },
  { key: 'position', label: 'Position', moves: ['jump', 'dive', 'wall'], when: CONTACT, options: POSITIONS },
  { key: 'hit_position', label: 'Fielder', moves: ['hit'], options: [['auto', 'Best placed'], ...POSITIONS] },
  { key: 'by', label: 'Get the ball there by', moves: ['throw'], options: [['throw', 'Throwing it'], ['carry', 'Running it in']] },
  { key: 'throw_from', send: 'position', label: 'From', moves: ['throw'], options: POSITIONS },
  { key: 'base', label: 'To', moves: ['throw'], options: [[1, 'First'], [2, 'Second'], [3, 'Third'], [0, 'Home']] },
  { key: 'flick', label: 'Flick the stick to the base', moves: ['throw'], when: s => s.by === 'throw', options: [['none', 'No'], ['early', 'Before the catch'], ['hand', 'Ball in hand']] },
  { key: 'chemistry', label: 'Chemistry with the receiver', moves: ['throw'], when: s => s.by === 'throw', options: [['none', 'Neutral'], ['good', 'Good'], ['bad', 'Bad, goes wide']] },
  { key: 'runner', label: 'A runner to throw out', moves: ['throw'], when: s => s.by === 'throw', options: [['yes', 'Yes'], ['no', 'No']] },
  { key: 'receiver', label: 'Receiver', moves: ['throw'], when: s => s.by === 'throw', character: true },
  { key: 'aim', label: 'Where the ball goes', moves: ['dive'], options: [['limit', "Each fielder's limit"], ['fixed', 'Same distance']] },
  { key: 'aim', label: 'Ball height', moves: ['wall'], options: [['limit', "Each fielder's limit"], ['fixed', 'Same height']] },
  { key: 'distance', label: 'Ball distance from the fielder', moves: ['dive'], when: s => s.aim === 'fixed', range: [0.5, 25, 0.1] },
  { key: 'ball_height', label: 'Ball height at the wall', moves: ['wall'], when: s => s.aim === 'fixed', range: [0.5, 14, 0.1] },
  { key: 'dive_frames', label: 'Frames until the ball gets there', moves: ['dive'], when: PRESS, range: [7, 61, 1] },
  { key: 'liner_height', label: 'Line drive height', moves: ['dive'], when: s => PRESS(s) && s.ball_type === 'liner', range: [0.1, 4, 0.05] },
  { key: 'wall_frames', label: 'Frames until the ball gets there', moves: ['wall'], when: PRESS, range: [10, 60, 1] },
  { key: 'wall_distance', label: 'Distance from the ball at the wall', moves: ['wall'], when: PRESS, range: [0.5, 10, 0.1] },
  { key: 'approach', label: 'Angle into the wall (degrees)', moves: ['wall'], when: PRESS, range: [-80, 80, 1] },
  { key: 'wall_angle', label: 'Part of the wall (degrees from centre)', moves: ['wall'], range: [-38, 38, 1] },
  { key: 'frames_jump', send: 'frames', label: 'Top of the jump, frames after contact', moves: ['jump'], when: CONTACT, range: [40, 300, 1] },
  { key: 'frames_dive', send: 'frames', label: 'Hang time (frames)', moves: ['dive'], when: CONTACT, range: [30, 300, 1] },
  { key: 'frames_wall', send: 'frames', label: 'Frames from contact to the wall', moves: ['wall'], when: CONTACT, range: [80, 360, 1] },
];
const active = () => OPTIONS.filter(o => o.moves.includes(state.move) && (!o.when || o.when(state)));

function buildOptions() {
  $('tabs').replaceChildren(...segmented(MOVES, state.move, v => { state.move = v; rebuild(); }, 'Move').children);
  const box = $('options');
  box.replaceChildren();
  const park = el('select', { id: 'stadium' });
  for (const name of stadiums) park.append(el('option', { value: name, textContent: name, selected: name === state.stadium }));
  park.addEventListener('change', async () => {
    state.stadium = park.value;
    await loadStadium();
    request();
  });
  box.append(el('div', { className: 'row' }, el('label', { htmlFor: 'stadium', textContent: 'Stadium' }), park));
  for (const o of active()) {
    const row = el('div', { className: 'row' });
    if (o.character) {
      const pick = el('select', { id: `o-${o.key}` });
      for (const ch of characters) pick.append(el('option', { value: ch.id, textContent: ch.name, selected: ch.id === state[o.key] }));
      pick.addEventListener('change', () => { state[o.key] = Number(pick.value); request(); });
      row.append(el('label', { htmlFor: pick.id, textContent: o.label }), pick);
    } else if (o.options) {
      row.append(el('div', { className: 'label', textContent: o.label }),
        segmented(o.options, state[o.key], v => { state[o.key] = v; rebuild(); }, o.label));
    } else {
      const [min, max, step] = o.range;
      const id = `o-${o.key}`;
      const value = el('span', { className: 'val', textContent: state[o.key] });
      const input = el('input', { type: 'range', id, min, max, step });
      input.value = state[o.key];
      input.addEventListener('input', () => {
        state[o.key] = Number(input.value);
        value.textContent = input.value;
        request();
      });
      row.append(el('label', { htmlFor: id }, `${o.label}: `, value), input);
    }
    box.append(row);
  }
  $('hitform').hidden = state.move !== 'hit';
}

function buildSlots() {
  const box = $('slots');
  box.replaceChildren();
  state.characters.forEach((c, i) => {
    const pick = el('select', { ariaLabel: `Fielder ${i + 1}` });
    for (const ch of characters) pick.append(el('option', { value: ch.id, textContent: ch.name, selected: ch.id === c.id }));
    pick.addEventListener('change', () => { c.id = Number(pick.value); rebuild(); });
    const star = el('input', { type: 'checkbox', checked: c.starred });
    star.addEventListener('change', () => { c.starred = star.checked; request(); });
    const drop = el('button', { type: 'button', textContent: '×', ariaLabel: `Remove fielder ${i + 1}`, disabled: state.characters.length === 1 });
    drop.addEventListener('click', () => { state.characters.splice(i, 1); rebuild(); });
    box.append(el('div', { className: 'slot' },
      el('span', { className: 'dot', style: { background: COLORS[i] } }), pick,
      el('label', { className: 'inline', title: 'Superstar: the starred stats' }, star, 'Star'), drop));
  });
  $('add').disabled = state.characters.length >= COLORS.length;
}

function rebuild() {
  buildSlots();
  buildOptions();
  drawTable();
  request();
}

// ------------------------------------------------------------ requests

let asked = 0;
let timer;
function request() {
  clearTimeout(timer);
  timer = setTimeout(load, 120);
}

async function load() {
  const body = { move: state.move, stadium: state.stadium, characters: state.characters };
  for (const o of active()) body[o.key === 'hit_position' ? 'position' : (o.send || o.key)] = state[o.key];
  if (state.move === 'hit') body.hit = state.hit;
  history.replaceState(null, '', '#' + encodeURIComponent(JSON.stringify(state)));
  const mine = ++asked;
  let data;
  try {
    const resp = await fetch('/api/fielding/scene', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    data = await resp.json();
  } catch {
    if (mine === asked) $('status').textContent = "Can't reach the visualizer's server.";
    return;
  }
  if (mine !== asked) return;   // a newer request is on its way
  $('status').textContent = data.error || (data.errors || []).join('\n');
  if (data.error) return;
  sceneData = data;
  buildStage();
  buildCards();
  buildBanner();
  buildChart();
  $('notes').replaceChildren(...data.notes.map(n => el('li', { textContent: n })));
}

async function loadStadium() {
  const resp = await fetch(`/api/stadium/${encodeURIComponent(state.stadium)}`);
  renderer.setStadium(state.stadium, await resp.json());
  framedFor = null;
}

// ------------------------------------------------------------ the stage

const vec = (p) => new THREE.Vector3(p[0], p[1], p[2]);

function label(text, cls, color) {
  const div = el('div', { className: `lbl ${cls}`, textContent: text });
  if (color) div.style.setProperty('--c', color);
  return new CSS2DObject(div);
}

function clearStage() {
  stage.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
    if (o.isCSS2DObject) o.element.remove();
  });
  stage.clear();
  drawn = [];
}

const glass = (color, opacity) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
});

// A range on the ground: solid, or dashed when it isn't a catch.
function groundRing(ring, color, lift) {
  const style = {
    run: [color, 0.55, 0.1, 1], dive: [color, 1, 0.2, 1], catch: [color, 1, 0.16, 1], wall: [color, 0.9, 0.12, 1],
    miss: [color, 0.6, 0.12, 0.5], plain: ['#ffffff', 0.85, 0.12, 0.5],
  }[ring.kind];
  const [tint, opacity, width, fill] = style;
  const group = new THREE.Group();
  const pieces = fill === 1 ? 1 : 28;
  const arc = (Math.PI * 2) / pieces;
  for (let i = 0; i < pieces; i++) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(ring.radius - width, 0), ring.radius, fill === 1 ? 72 : 3, 1, i * arc, arc * fill),
      glass(tint, opacity));
    group.add(mesh);
  }
  group.rotation.x = -Math.PI / 2;
  group.position.set(ring.center[0], ring.center[1] + lift, ring.center[2]);
  return group;
}

// One dot per frame, so the gaps show the speed.
function dots(points, radius, color) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(radius, 8, 6), new THREE.MeshBasicMaterial({ color }), Math.max(points.length, 1));
  const m = new THREE.Matrix4();
  points.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p[0], p[1] + 0.06, p[2])));
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

function buildStage() {
  clearStage();
  sceneData.actors.forEach((a, i) => {
    const color = COLORS[i];
    const root = new THREE.Group();
    stage.add(root);

    // the fielder: a cylinder as tall as they can catch standing
    const figure = new THREE.Group();
    const h = a.body.height, r = Math.max(a.body.radius, 0.25);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), new THREE.MeshLambertMaterial({ color }));
    body.position.y = h / 2;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.06, 0.1, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    cap.position.y = h;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, r * 0.9, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, h * 0.72, r * 1.2);
    const tilt = new THREE.Group();
    tilt.rotation.order = 'YXZ';
    tilt.add(body, cap, nose);
    figure.add(tilt);
    const who = label(a.position ? `${a.name} (${a.position})` : a.name, 'who', color);
    who.position.y = h + 1;
    // fielders sharing a spot get their names stacked, not on top of each other
    const near = sceneData.actors.slice(0, i).filter(o => Math.hypot(o.path[0][0] - a.path[0][0], o.path[0][2] - a.path[0][2]) < 3).length;
    who.element.style.marginTop = `${-26 * near}px`;
    figure.add(who);
    root.add(figure);

    // the catch hitbox, carried along
    const zoneHeight = a.zone.high - a.zone.low;
    const zone = new THREE.Group();
    const shell = new THREE.CylinderGeometry(a.zone.radius, a.zone.radius, zoneHeight, 40);
    zone.add(new THREE.Mesh(shell, glass(color, 0.2)),
      new THREE.LineSegments(new THREE.EdgesGeometry(shell, 30), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })));
    zone.children.forEach(c => { c.position.y = a.zone.low + zoneHeight / 2; });
    root.add(zone);

    const rings = new THREE.Group();
    a.rings.forEach((ring, k) => rings.add(groundRing(ring, color, 0.05 + 0.012 * (i * 4 + k))));
    root.add(rings);

    // trails: a faint line for the whole path, dots for what's been covered
    const trails = new THREE.Group();
    const line = (points, tint) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(vec)),
      new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: 0.55 }));
    const pathDots = dots(a.path, 0.1, color);
    trails.add(line(a.path, color), pathDots);
    const flight = a.ball.filter(Boolean);
    const ballDots = dots(flight, 0.09, '#ffffff');
    if (flight.length) trails.add(line(flight, '#ffffff'), ballDots);
    root.add(trails);

    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    ball.visible = false;
    root.add(ball);
    // its shadow, straight below: without one a high ball's place is hard to read
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), glass('#000000', 0.55));
    shadow.rotation.x = -Math.PI / 2;
    root.add(shadow);

    // the arm out to the ball: how much of a dive is the dive range
    const arm = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xffffff }));
    arm.visible = false;
    arm.frustumCulled = false;
    root.add(arm);

    if (a.press !== null) {
      const at = a.path[Math.min(a.press, a.path.length - 1)];
      const mark = label('A', 'small');
      mark.position.set(at[0], 0.2, at[2]);
      root.add(mark);
    }
    if (a.ball_mark) {
      const mark = label(`${a.ball_mark[1].toFixed(2)} high`, 'small');
      mark.position.set(...a.ball_mark);
      root.add(mark);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), glass('#ffffff', 0.7));
      top.position.set(...a.ball_mark);
      root.add(top);
    }
    const result = a.caught === null ? null : label(a.caught && state.move !== 'throw' ? 'Caught' : a.verdict, 'small', color);
    if (result) { result.visible = false; root.add(result); }

    drawn.push({ a, figure, tilt, zone, rings, trails, pathDots, ballDots, ball, shadow, arm, result, heading: 0 });
  });
  applyShow();
  $('scrub').max = Math.max(sceneData.frames - 1, 0);
  const setup = [state.move, state.measure, state.stadium, state.position, state.wall_angle, state.characters.length, state.ball_type, state.throw_from, state.base, state.by,
    state.move === 'hit' ? JSON.stringify([state.hit, state.hit_position]) : ''].join();
  if (setup !== framedFor) { framedFor = setup; frame = 0; frameView('close'); }
  if (frame >= sceneData.frames) frame = 0;
  pose();
}

function applyShow() {
  for (const d of drawn) {
    d.zone.visible = show.zone;
    d.rings.visible = show.rings;
    d.trails.visible = show.trails;
  }
}

function headingAt(path, n) {
  for (let k = Math.min(n, path.length - 1); k > 0; k--) {
    const dx = path[k][0] - path[k - 1][0], dz = path[k][2] - path[k - 1][2];
    if (Math.hypot(dx, dz) > 1e-4) return Math.atan2(dx, dz);
  }
  for (let k = 1; k < path.length; k++) {
    const dx = path[k][0] - path[k - 1][0], dz = path[k][2] - path[k - 1][2];
    if (Math.hypot(dx, dz) > 1e-4) return Math.atan2(dx, dz);
  }
  return Math.atan2(-path[0][0], -path[0][2]);
}

function pose() {
  if (!sceneData || !sceneData.actors.length) return;
  const f = Math.floor(frame);
  for (const d of drawn) {
    const { a } = d;
    const n = Math.min(f, a.path.length - 1);
    const at = a.path[n];
    d.figure.position.set(...at);
    d.zone.position.set(...at);
    const facing = a.facing ? Math.atan2(...a.facing) : headingAt(a.path, a.pose === 'wall' && a.press !== null ? Math.min(n, a.press + 15) : n);
    d.tilt.rotation.y = facing;
    const end = a.pose === 'dive' ? a.path.length - 1 : null;
    const lean = end === null ? 0 : Math.max(0, Math.min(1, 1 - (end - n) / DIVE_TILT_FRAMES));
    d.tilt.rotation.x = lean * 1.45;
    d.pathDots.count = n + 1;

    const flying = a.ball.length > 0;
    const b = flying ? a.ball[Math.min(f, a.ball.length - 1)] : null;
    d.ball.visible = !!b;
    if (b) d.ball.position.set(...b);
    d.shadow.visible = !!b;
    if (b) d.shadow.position.set(b[0], 0.09, b[2]);
    d.ballDots.count = flying ? Math.min(f + 1, a.ball.length) : 0;

    d.arm.visible = !!b && a.pose === 'dive' && a.caught === true && lean > 0.5;
    if (d.arm.visible) {
      const p = d.arm.geometry.attributes.position;
      p.setXYZ(0, at[0], 0.4, at[2]);
      p.setXYZ(1, b[0], b[1], b[2]);
      p.needsUpdate = true;
    }
    if (d.result) {
      const done = a.caught ? a.catch : Math.max(a.path.length, a.ball.length) - 1;
      d.result.visible = f >= done;
      const spot = a.caught && b ? b : at;
      d.result.position.set(spot[0], spot[1] + (a.caught ? 0.9 : a.body.height + 2.2), spot[2]);
    }
  }
  $('scrub').value = f;
  const press = sceneData.actors[0].press;
  const same = press !== null && sceneData.actors.every(a => a.press === press);
  const since = same ? (f < press ? `, ${press - f} before A` : `, ${f - press} after A`) : '';
  $('clock').textContent = `Frame ${f}${since}`;
}

// ------------------------------------------------------------ camera

const VIEWS = [['close', 'Close up'], ['field', 'Whole play'], ['side', 'Side on'], ['top', 'From above']];

function frameView(view) {
  const box = new THREE.Box3();
  for (const a of sceneData?.actors ?? []) {
    for (const p of a.path) box.expandByPoint(new THREE.Vector3(-p[0], p[1], p[2]));
    box.expandByPoint(new THREE.Vector3(-a.path[0][0], a.body.height + 1.5, a.path[0][2]));
    for (const r of a.rings) {
      box.expandByPoint(new THREE.Vector3(-r.center[0] - r.radius, 0, r.center[2] - r.radius));
      box.expandByPoint(new THREE.Vector3(-r.center[0] + r.radius, 0, r.center[2] + r.radius));
    }
    if (state.move === 'jump' ? view === 'field' : true) for (const p of a.ball.filter(Boolean).slice(state.move === 'throw' || (state.move === 'hit' && view === 'field') ? 0 : state.move === 'hit' ? -12 : -25)) box.expandByPoint(new THREE.Vector3(-p[0], p[1], p[2]));
  }
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const fov = THREE.MathUtils.degToRad(renderer.camera.fov / 2);
  const aspect = renderer.camera.aspect;
  // away from home plate through the middle of the play, and across it
  const out = new THREE.Vector3(center.x, 0, center.z);
  if (out.length() < 5 || (state.move === 'hit' && view === 'field')) out.set(0, 0, 1);
  out.normalize();
  const across = new THREE.Vector3(out.z, 0, -out.x);
  const from = {
    close: out.clone().multiplyScalar(-1).setY(0.5),
    field: out.clone().multiplyScalar(-1).setY(0.6),
    side: across.clone().addScaledVector(out, -0.35).setY(0.3),
    top: out.clone().multiplyScalar(-0.05).setY(1),
  }[view].normalize();
  const flat = Math.hypot(size.x, size.z);
  const need = Math.max(size.y * 0.75, flat / aspect * 0.62, flat * (view === 'top' ? 0.55 : 0.3), 3.5);
  renderer.controls.target.copy(center);
  renderer.camera.position.copy(center).addScaledVector(from, need / Math.tan(fov) + 2);
  renderer.controls.update();
  if (state.move !== 'throw') return;
  // A throw's two ends both matter: back off until they're clear of the edges and the player.
  const ends = [box.min.x, box.max.x].flatMap(x => [box.min.z, box.max.z].map(z => new THREE.Vector3(x, 0, z)));
  for (let i = 0; i < 25; i++) {
    renderer.camera.updateMatrixWorld();
    const seen = ends.map(p => p.clone().project(renderer.camera));
    if (seen.every(p => p.z < 1 && Math.abs(p.x) < 0.9 && p.y < 0.85 && p.y > -0.72)) break;
    renderer.camera.position.sub(center).multiplyScalar(1.08).add(center);
    renderer.controls.update();
  }
}

// ------------------------------------------------------------ cards, banner, chart

function buildCards() {
  $('cards').replaceChildren(...sceneData.actors.map((a, i) => {
    const list = el('dl');
    for (const s of a.stats) list.append(el('div', {}, el('dt', { textContent: s.label }), el('dd', { textContent: s.value })));
    const icon = a.caught === null ? '' : a.caught ? '✓ ' : '✕ ';
    return el('section', { className: 'card', style: { '--c': COLORS[i] } },
      el('h2', { textContent: a.name + (a.starred ? ' ★' : '') }),
      el('div', { className: 'verdict', textContent: icon + a.verdict }), list);
  }));
}

const OUTCOMES = {
  home_run: "it's a home run", foul: "it's foul", ground_rule_double: "it's a ground rule double",
  in_play: 'it stays in play', stopped: 'it rolls to a stop', fielded: "it's fielded on the ground", caught: "it's caught",
};

function buildBanner() {
  const h = sceneData.hit;
  if (!h) { $('banner').replaceChildren(); return; }
  const who = sceneData.actors.filter(a => a.caught).map(a => a.name);
  const all = who.length === sceneData.actors.length;
  $('banner').replaceChildren(
    el('strong', { textContent: !who.length ? '✕ Not catchable' : all ? '✓ Catchable' : `✓ Catchable by ${who.join(', ')}` }),
    el('span', { textContent: `If nobody catches it: ${OUTCOMES[h.outcome.toLowerCase().replaceAll(' ', '_')] ?? h.outcome}. ${h.distance.toFixed(1)} carry, ${h.hang} frames in the air, ${h.apex.toFixed(1)} at its highest` }));
}

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, text) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}
function niceStep(span, count) {
  const raw = span / count, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map(m => m * p).find(s => s >= raw);
}

function buildChart() {
  const box = $('chart');
  const c = sceneData.curves;
  const series = (c?.series ?? []).map((s, i) => ({ ...s, i })).filter(s => s.points.length);
  if (!series.length) { box.replaceChildren(); return; }
  const tip = el('div', { id: 'tip' });
  const plot = svg('svg', { role: 'img', 'aria-label': `${c.title}, by ${c.x.toLowerCase()}` });
  box.replaceChildren(el('h2', { textContent: c.title }), plot, tip);
  const W = box.clientWidth || 360, H = 194, L = 30, R = 84, T = 8, B = 30;
  plot.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const xs = series.flatMap(s => s.points.map(p => p[0])), ys = series.flatMap(s => s.points.map(p => p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys) * 1.05;
  const X = v => L + (v - x0) / (x1 - x0 || 1) * (W - L - R), Y = v => H - B - v / y1 * (H - T - B);
  for (let v = 0, s = niceStep(y1, 4); v <= y1; v += s) {
    plot.append(svg('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#2c2c3a' }),
      svg('text', { x: L - 5, y: Y(v) + 3.5, 'text-anchor': 'end' }, +v.toFixed(2)));
  }
  const sx = niceStep(x1 - x0 || 1, 5);
  for (let v = Math.ceil(x0 / sx) * sx; v <= x1; v += sx) plot.append(svg('text', { x: X(v), y: H - B + 14, 'text-anchor': 'middle' }, v));
  plot.append(svg('text', { x: (L + W - R) / 2, y: H - 3, 'text-anchor': 'middle' }, c.x));
  const ends = [];
  for (const s of series) {
    plot.append(svg('path', { d: 'M' + s.points.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L'), fill: 'none', stroke: COLORS[s.i], 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const last = s.points[s.points.length - 1];
    ends.push({ s, x: X(last[0]), y: Y(last[1]), at: Y(last[1]) });
  }
  // names at the line ends, nudged apart where the lines finish together
  ends.sort((a, b) => a.at - b.at);
  for (let k = 1; k < ends.length; k++) ends[k].at = Math.max(ends[k].at, ends[k - 1].at + 13);
  const over = ends[ends.length - 1].at - (H - B);
  if (over > 0) for (const e of ends) e.at -= over;
  for (const e of ends) {
    plot.append(svg('line', { x1: e.x + 2, y1: e.y, x2: W - R + 8, y2: e.at, stroke: COLORS[e.s.i], 'stroke-width': 1, opacity: 0.6 }),
      svg('circle', { cx: W - R + 11, cy: e.at, r: 4, fill: COLORS[e.s.i] }),
      svg('text', { x: W - R + 18, y: e.at + 3.5, class: 'end' }, e.s.name));
  }
  const cross = svg('line', { y1: T, y2: H - B, stroke: '#a2a2b4', visibility: 'hidden' });
  plot.append(cross);
  plot.addEventListener('pointermove', ev => {
    const r = plot.getBoundingClientRect();
    const v = Math.round(x0 + (ev.clientX - r.left - L) / (W - L - R) * (x1 - x0));
    if (v < x0 || v > x1) { cross.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; return; }
    cross.setAttribute('x1', X(v)); cross.setAttribute('x2', X(v)); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(el('div', { textContent: `${c.x}: ${v}` }), ...series.map(s => {
      const near = s.points.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a));
      const has = Math.abs(near[0] - v) <= 2;
      return el('div', {}, el('span', { className: 'dot', style: { background: COLORS[s.i], width: '8px', height: '8px' } }), ` ${s.name}: ${has ? near[1].toFixed(2) : 'none'}`);
    }));
    tip.style.display = 'block';
    tip.style.left = `${Math.min(X(v) + 10, W - tip.offsetWidth)}px`;
    tip.style.top = '24px';
  });
  plot.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; });
}

// ------------------------------------------------------------ the table

const COLUMNS = [
  ['name', 'Character', 'text'], ['speed', 'Jog speed', 3], ['stand', 'Standing catch height', 2], ['jump', 'Jump catch height', 2],
  ['jump_radius', 'Jump catch radius', 2], ['wall', 'Wall ability', 'text'], ['wall_top', 'Wall jump catch height', 2],
  ['throw_speed', 'Throw speed', 3], ['to_first', 'Short to first, frames', 0],
  ['dive_range', 'Dive range', 2], ['dive_35', 'Dive reach, 35 frames', 2], ['dive_best', 'Dive reach, earliest press', 2], ['abilities', 'Fielding abilities', 'text'],
];
let sort = { key: 'dive_best', down: true };

function drawTable() {
  if (!$('table').open) return;
  const rows = [...roster].sort((a, b) => {
    const x = a[sort.key], y = b[sort.key];
    if (x === y) return a.id - b.id;
    if (x === null || x === '') return 1;
    if (y === null || y === '') return -1;
    return (x > y ? 1 : -1) * (sort.down ? -1 : 1);
  });
  const head = el('tr');
  for (const [key, text, kind] of COLUMNS) {
    const th = el('th', { className: kind === 'text' ? 'text' : '' });
    if (key === sort.key) th.setAttribute('aria-sort', sort.down ? 'descending' : 'ascending');
    const b = el('button', { type: 'button', textContent: text + (key === sort.key ? (sort.down ? ' ↓' : ' ↑') : '') });
    b.addEventListener('click', () => { sort = { key, down: key === sort.key ? !sort.down : kind !== 'text' }; drawTable(); });
    th.append(b);
    head.append(th);
  }
  const body = el('tbody');
  for (const r of rows) {
    const slot = state.characters.findIndex(c => c.id === r.id);
    const tr = el('tr', { className: slot >= 0 ? 'on' : '' });
    for (const [key, , kind] of COLUMNS) {
      const v = r[key];
      const td = el('td', { className: kind === 'text' ? 'text' : '' });
      if (key === 'name') {
        const b = el('button', { type: 'button', ariaPressed: String(slot >= 0) });
        if (slot >= 0) b.append(el('span', { className: 'dot', style: { background: COLORS[slot] } }), ' ');
        b.append(v);
        td.append(b);
      } else td.textContent = v === null || v === '' ? '' : Array.isArray(v) ? v.join(', ') : kind === 'text' ? v : v.toFixed(kind);
      tr.append(td);
    }
    tr.addEventListener('click', () => {
      if (slot >= 0) { if (state.characters.length > 1) state.characters.splice(slot, 1); }
      else if (state.characters.length < COLORS.length) state.characters.push({ id: r.id, starred: false });
      else state.characters[COLORS.length - 1] = { id: r.id, starred: false };
      rebuild();
    });
    body.append(tr);
  }
  $('tablewrap').replaceChildren(el('table', {}, el('thead', {}, head), body));
}

// ------------------------------------------------------------ player

function setPlaying(on) {
  playing = on;
  $('play').textContent = on ? 'Pause' : 'Play';
}
function buildSpeeds() {
  $('speeds').replaceChildren(...segmented([[1, '1×'], [0.5, '½×'], [0.25, '¼×']], speed, v => { speed = v; buildSpeeds(); }, 'Speed').children);
}
$('play').addEventListener('click', () => setPlaying(!playing));
$('scrub').addEventListener('input', () => { setPlaying(false); frame = Number($('scrub').value); pose(); });
window.addEventListener('keydown', e => {
  if (e.target.closest('input, select, button, a, summary, dialog')) return;
  if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    setPlaying(false);
    const total = Math.max(sceneData?.frames ?? 1, 1);
    frame = (Math.floor(frame) + (e.key === 'ArrowRight' ? 1 : total - 1)) % total;
    pose();
  }
});

let last = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const elapsed = Math.min(now - last, 100);
  last = now;
  if (!playing || !sceneData?.frames) return;
  frame = (frame + elapsed / 1000 * FPS * speed) % sceneData.frames;
  pose();
}

// ------------------------------------------------------------ start

async function init() {
  const get = async (url) => (await fetch(url)).json();
  const [chars, parks, all] = await Promise.all([get('/api/characters'), get('/api/stadiums'), get('/api/fielding/roster')]);
  characters = chars.characters;
  roster = all.characters;
  stadiums = parks.stadiums;
  if (!stadiums.includes(state.stadium)) state.stadium = parks.default;

  $('add').addEventListener('click', () => {
    const next = characters.find(c => !state.characters.some(s => s.id === c.id));
    state.characters.push({ id: next.id, starred: false });
    rebuild();
  });
  $('opentable').addEventListener('click', () => { $('table').showModal(); drawTable(); });
  $('closetable').addEventListener('click', () => $('table').close());
  for (const [key, text] of [['zone', 'Catch hitbox'], ['rings', 'Ranges'], ['trails', 'Paths, one dot a frame']]) {
    const box = el('input', { type: 'checkbox', checked: show[key] });
    box.addEventListener('change', () => { show[key] = box.checked; applyShow(); });
    $('shows').append(el('div', {}, el('label', { className: 'inline' }, box, text)));
  }
  for (const [view, text] of VIEWS) {
    const b = el('button', { type: 'button', textContent: text });
    b.addEventListener('click', () => frameView(view));
    $('views').append(b);
  }
  buildSpeeds();
  setPlaying(playing);
  await buildControls($('hitform'), hit => { state.hit = hit; request(); }, { sections: HIT_SECTIONS, initial: state.hit });
  await loadStadium();
  buildSlots();
  buildOptions();
  await load();
  requestAnimationFrame(tick);
}
window.addEventListener('resize', () => { if (sceneData) buildChart(); });
init();
// for checking the page from a script
window.fieldingDemo = { state, rebuild, frameView, setFrame: (n) => { setPlaying(false); frame = n; pose(); }, scene: () => sceneData };

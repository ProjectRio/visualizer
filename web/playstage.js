// playstage.js: people and balls moving on the field, frame by frame.
//
// Draws a scene of actors (fielders or runners, each with where they are on
// every frame, and a ball) on the park a HitRenderer draws. It knows no game
// rule and touches no page: whoever owns the controls gives it a scene and
// tells it which frame to show.
//
//   const renderer = new HitRenderer({ viewport, labels, orbit: true });
//   renderer.setStadium(name, stadiumJson);
//   const stage = createPlayStage(renderer);
//   stage.setScene(scene);            // rio_visualizer.fielding / .running shape
//   stage.frameView('close');         // 'close' | 'field' | 'side' | 'top'
//   stage.setFrame(42);               // the game's frames, 60 a second
//   stage.dispose();
//
// An actor needs only `name`, `body: {radius, height}` and `path` ([x, y, z]
// per frame, game coordinates). See rio_visualizer/plays.py for the rest.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/** One per actor, in order; an actor can carry its own `color` instead. */
export const PLAY_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500'];
export const PLAY_VIEWS = [['close', 'Close up'], ['field', 'Whole play'], ['side', 'Side on'], ['top', 'From above']];

const DIVE_TILT_FRAMES = 14;   // the body tips over this long before the ball gets there

/** What an actor leaves out. */
const ACTOR = { ball: [], rings: [], press: null, catch: null, caught: null, ball_mark: null, zone: null, slides: [], pose: 'stand' };

function el(tag, props = {}, ...children) {
  const { style, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (style) for (const [k, v] of Object.entries(style)) e.style.setProperty(k, v);
  e.append(...children);
  return e;
}

export function createPlayStage(renderer, { colors = PLAY_COLORS } = {}) {
  const stage = new THREE.Group();
  renderer.world.add(stage);
  const show = { zone: true, rings: true, trails: true };
  let sceneData = null;
  let drawn = [];         // per actor, what moves
  let frame = 0;
  const colorOf = (a, i) => a.color ?? colors[i % colors.length];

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
    if (!sceneData) return;
    sceneData.actors.forEach((a, i) => {
      const color = colorOf(a, i);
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
      const zone = new THREE.Group();
      if (a.zone) {
        const zoneHeight = a.zone.high - a.zone.low;
        const shell = new THREE.CylinderGeometry(a.zone.radius, a.zone.radius, zoneHeight, 40);
        zone.add(new THREE.Mesh(shell, glass(color, 0.2)),
          new THREE.LineSegments(new THREE.EdgesGeometry(shell, 30), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })));
        zone.children.forEach(c => { c.position.y = a.zone.low + zoneHeight / 2; });
      }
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
      const result = a.result ? label(a.result, 'small', color) : null;
      if (result) { result.visible = false; root.add(result); }

      drawn.push({ a, figure, tilt, zone, rings, trails, pathDots, ballDots, ball, shadow, arm, result, heading: 0 });
    });
    applyShow();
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
    if (!sceneData) return;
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
      const slide = a.slides.find(([from, to]) => n >= from && n <= to);
      d.tilt.rotation.x = slide ? -1.2 * Math.min(1, (n - slide[0]) / 6) : lean * 1.45;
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
        const done = a.catch ?? Math.max(a.path.length, a.ball.length) - 1;
        d.result.visible = f >= done;
        const spot = a.caught && b ? b : at;
        d.result.position.set(spot[0], spot[1] + (a.caught ? 0.9 : a.body.height + 2.2), spot[2]);
      }
    }
  }

  /**
   * Point the camera at the play. `balls` is how much of each ball's flight has
   * to fit: null for none, or where to slice it from (0 all, -25 the last 25
   * frames). `fit` backs off until both ends of the play are clear of the edges;
   * `straight` looks out from home plate whatever the play's direction.
   * @param {string} [view]  one of PLAY_VIEWS
   * @param {{ balls?: number | null, fit?: boolean, straight?: boolean }} [framing]
   */
  function frameView(view = 'close', { balls = -25, fit = false, straight = false } = {}) {
    const box = new THREE.Box3();
    for (const a of sceneData?.actors ?? []) {
      for (const p of a.path) box.expandByPoint(new THREE.Vector3(-p[0], p[1], p[2]));
      box.expandByPoint(new THREE.Vector3(-a.path[0][0], a.body.height + 1.5, a.path[0][2]));
      for (const r of a.rings) {
        box.expandByPoint(new THREE.Vector3(-r.center[0] - r.radius, 0, r.center[2] - r.radius));
        box.expandByPoint(new THREE.Vector3(-r.center[0] + r.radius, 0, r.center[2] + r.radius));
      }
      if (balls !== null) for (const p of a.ball.filter(Boolean).slice(balls)) box.expandByPoint(new THREE.Vector3(-p[0], p[1], p[2]));
    }
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const fov = THREE.MathUtils.degToRad(renderer.camera.fov / 2);
    const aspect = renderer.camera.aspect;
    // away from home plate through the middle of the play, and across it
    const out = new THREE.Vector3(center.x, 0, center.z);
    if (out.length() < 5 || straight) out.set(0, 0, 1);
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
    if (!fit) return;
    // Both ends of the play matter: back off until they're clear of the edges and the player.
    const ends = [box.min.x, box.max.x].flatMap(x => [box.min.z, box.max.z].map(z => new THREE.Vector3(x, 0, z)));
    for (let i = 0; i < 25; i++) {
      renderer.camera.updateMatrixWorld();
      const seen = ends.map(p => p.clone().project(renderer.camera));
      if (seen.every(p => p.z < 1 && Math.abs(p.x) < 0.9 && p.y < 0.85 && p.y > -0.72)) break;
      renderer.camera.position.sub(center).multiplyScalar(1.08).add(center);
      renderer.controls.update();
    }
  }

  return {
    /** Draw a scene (null clears it), at the current frame. */
    setScene(scene) {
      sceneData = scene && { ...scene, actors: scene.actors.map(a => ({ ...ACTOR, ...a })) };
      buildStage();
      pose();
    },
    setFrame(n) { frame = n; pose(); },
    /** Which layers to draw: `zone` (catch hitboxes), `rings` (ranges), `trails` (paths). */
    setShow(patch) { Object.assign(show, patch); applyShow(); },
    frameView,
    dispose() { clearStage(); renderer.world.remove(stage); },
  };
}

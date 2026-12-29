// explorer.js: look around a park and the hits in it.
//
// The scene behind a page with its own controls: camera presets with free
// orbit, looping balls with trails and landing effects, distance rings,
// fielder markers, and bundles of a thousand shots at once. The park itself is
// HitRenderer's (renderer.js), so it always matches the visualizer.
//
// Every camera behavior and visual layer is an option the caller composes:
// pass initial choices to the constructor, then drive them at runtime with
// setLook / setCameraPreset / setPlaybackSpeed / setUnits.
//
//   const scene = new HitExplorer(element, { cameraPreset: 'broadcast', bloom: true });
//   scene.setStadium('Mario Stadium', stadiumJson);
//   scene.setHit(sim);      // { paths: [{ points, final, maxHeightPoint }] }
//   scene.dispose();
//
// Written for the Rio Web site, which imports it from this repo.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HitRenderer } from './renderer.js';
import { makeGlowTexture, pulseGlow } from './stadium.js';

const METERS_TO_FEET = 3.28084;
export const PATH_COLORS = [0xffffff, 0xffd24d, 0x6ecbff, 0xff8fe1, 0x9dff8f];

const TRAIL_LEN = 22;

/** @typedef {'broadcast' | 'chase' | 'catcher' | 'blimp' | 'landing'} CameraPresetName */

/**
 * Layers that can be turned on and off at any time with setLook.
 * @typedef {object} ExplorerLook
 * @property {boolean} bloom           bright surfaces (lava, glows) actually glow
 * @property {boolean} trail           fading comet trail behind each ball
 * @property {boolean} impact          shockwave ring and particles when a ball lands
 * @property {boolean} distanceRings   rings from home plate, labeled in the current units
 * @property {boolean} apexMarker      dashed drop-line at the main path's highest point
 * @property {boolean} fielderMarkers  rings and labels from setFielders
 */

/** @type {ExplorerLook} */
const DEFAULT_LOOK = {
  bloom: false,
  trail: true,
  impact: true,
  distanceRings: false,
  apexMarker: false,
  fielderMarkers: true,
};

// Text label sprite. The material owns its texture (ownsMap) so disposeGroup
// frees it — canvas textures otherwise leak on every rebuild.
function makeLabelSprite(text, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(text, 64, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 64, 24);
  const mat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    opacity: 0.85,
    depthWrite: false
  });
  mat.userData.ownsMap = true;
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale * (128 / 48), scale, 1);
  return sprite;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class HitExplorer {
  composer = null;
  bloomPass = null;
  hitGroup = new THREE.Group();
  bundleGroup = new THREE.Group();
  fielderGroup = new THREE.Group();
  overlayGroup = new THREE.Group();
  animatedBalls = [];
  impacts = [];
  apexLine = null;
  glowTexture = makeGlowTexture();
  raf = 0;
  lastNow = performance.now();
  virtualMs = 0;
  speed = 1;
  tween = null;
  chasePrevBall = null;
  lastLanding = null; // scene coords
  useFeet = false;

  /**
   * @param {HTMLElement} container  positioned (relative or absolute), with a size
   * @param {Partial<ExplorerLook> & { cameraPreset?: CameraPresetName, introFlyIn?: boolean }} [options]
   *   introFlyIn: a one-time sweep from above center field down to the preset
   */
  constructor(container, options = {}) {
    this.container = container;
    /** @type {ExplorerLook} */
    this.look = { ...DEFAULT_LOOK, ...options };
    /** @type {CameraPresetName} */
    this.preset = options.cameraPreset ?? 'broadcast';

    this.labels = document.createElement('div');
    this.labels.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
    container.appendChild(this.labels);
    /** The renderer that draws the park. Hand it to createPlayStage() to put people on the field. */
    this.park = new HitRenderer({ viewport: container, labels: this.labels, orbit: true, autoRender: false });
    this.park.renderer.domElement.style.display = 'block';
    this.renderer = this.park.renderer;
    this.scene = this.park.scene;
    this.camera = this.park.camera;
    this.controls = this.park.controls;

    // Keep the camera out of the floor and from tunneling through geometry: no
    // orbiting below the horizon, no zooming inside the infield or far past it.
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 340;

    this.park.world.add(this.hitGroup, this.bundleGroup);
    // Groups with sprite labels live OUTSIDE the mirrored world (text would
    // render mirrored inside it); game X is negated when positioning instead.
    this.scene.add(this.fielderGroup, this.overlayGroup);

    const initial = this.presetPose(this.preset === 'chase' ? 'broadcast' : this.preset);
    if (options.introFlyIn) {
      this.camera.position.set(0, 130, 230);
      this.controls.target.set(0, 0, 40);
      this.startTween(initial.pos, initial.target, 2200);
    } else {
      this.camera.position.copy(initial.pos);
      this.controls.target.copy(initial.target);
    }
    if (this.preset === 'chase')
      this.controls.enabled = false;
    this.controls.update();

    if (this.look.bloom)
      this.enableBloom();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    const animate = () => {
      this.raf = requestAnimationFrame(animate);
      this.tick();
    };
    animate();
  }

  // --- public option surface -----------------------------------------------

  /** @param {Partial<ExplorerLook>} patch */
  setLook(patch) {
    const prev = this.look;
    this.look = { ...prev, ...patch };
    if (this.look.bloom !== prev.bloom) {
      if (this.look.bloom)
        this.enableBloom();
    }
    this.fielderGroup.visible = this.look.fielderMarkers;
    if (this.apexLine)
      this.apexLine.visible = this.look.apexMarker;
    for (const ball of this.animatedBalls)
      ball.trail.visible = this.look.trail;
    if (this.look.distanceRings !== prev.distanceRings)
      this.buildDistanceRings();
  }

  /** @returns {ExplorerLook} */
  getLook() {
    return { ...this.look };
  }

  /** @param {CameraPresetName} name */
  setCameraPreset(name, animate = true) {
    this.preset = name;
    this.tween = null;
    if (name === 'chase') {
      this.controls.enabled = false;
      this.chasePrevBall = null;
      return;
    }
    const { pos, target } = this.presetPose(name);
    if (animate) {
      this.startTween(pos, target, 1200);
    } else {
      this.controls.enabled = true;
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
    }
  }

  /** 1 = realtime, 0.25 = slow-mo, etc. */
  setPlaybackSpeed(speed) {
    this.speed = speed;
  }

  setUnits(useFeet) {
    if (this.useFeet === useFeet)
      return;
    this.useFeet = useFeet;
    if (this.look.distanceRings)
      this.buildDistanceRings();
  }

  // --- camera --------------------------------------------------------------

  presetPose(name) {
    switch (name) {
      case 'catcher':
        return { pos: new THREE.Vector3(0, 4.5, -12), target: new THREE.Vector3(0, 3, 45) };
      case 'blimp':
        return { pos: new THREE.Vector3(0, 175, 30), target: new THREE.Vector3(0, 0, 42) };
      case 'landing': {
        const L = this.lastLanding;
        if (!L)
          return this.presetPose('broadcast');
        const out = L.clone().setY(0);
        const dir = out.lengthSq() > 1 ? out.clone().normalize() : new THREE.Vector3(0, 0, 1);
        return {
          pos: out.clone().addScaledVector(dir, 22).add(new THREE.Vector3(0, 13, 0)),
          target: out.clone().add(new THREE.Vector3(0, 3, 0))
        };
      }
      case 'broadcast':
      default:
        return { pos: new THREE.Vector3(0, 55, -70), target: new THREE.Vector3(0, 0, 40) };
    }
  }

  startTween(toPos, toTarget, duration) {
    this.controls.enabled = false;
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
      start: performance.now(),
      duration
    };
  }

  updateCamera(now, dt) {
    if (this.tween) {
      const t = Math.min((now - this.tween.start) / this.tween.duration, 1);
      const e = easeInOutCubic(t);
      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
      if (t >= 1) {
        this.tween = null;
        if (this.preset !== 'chase')
          this.controls.enabled = true;
      }
    }
    else if (this.preset === 'chase' && this.animatedBalls.length > 0) {
      const ball = new THREE.Vector3();
      this.animatedBalls[0].mesh.getWorldPosition(ball);
      const vel = this.chasePrevBall ? ball.clone().sub(this.chasePrevBall) : null;
      this.chasePrevBall = ball.clone();
      let dir;
      if (vel && vel.setY(0).lengthSq() > 1e-6) {
        dir = vel.normalize();
      }
      else {
        const flat = ball.clone().setY(0);
        dir = flat.lengthSq() > 1 ? flat.normalize() : new THREE.Vector3(0, 0, 1);
      }
      const desired = ball
        .clone()
        .addScaledVector(dir, -11)
        .add(new THREE.Vector3(0, 5.5, 0));
      desired.y = Math.max(desired.y, 2.5);
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 3.5));
      this.controls.target.lerp(ball, 1 - Math.exp(-dt * 6));
    }
    this.controls.update();
    // Last-resort floor clamp (damping can briefly overshoot the polar limit).
    if (this.camera.position.y < 1.2)
      this.camera.position.y = 1.2;
  }

  // --- render loop ---------------------------------------------------------

  tick() {
    const now = performance.now();
    const dt = Math.min((now - this.lastNow) / 1000, 0.1);
    this.lastNow = now;
    this.virtualMs += dt * 1000 * this.speed;
    const frame = Math.floor((this.virtualMs * 60) / 1000);

    for (const ball of this.animatedBalls) {
      const idx = frame % ball.points.length;
      const p = ball.points[idx];
      ball.mesh.position.set(p[0], p[1], p[2]);
      if (this.look.trail)
        this.updateTrail(ball, idx);
      // Wrapped past the end of the path: the ball just "landed".
      if (idx < ball.lastIdx && this.look.impact && ball.points.length > 5) {
        this.spawnImpact(ball.points[ball.points.length - 1], ball.color, now);
      }
      ball.lastIdx = idx;
    }
    this.updateImpacts(now);

    this.updateCamera(now, dt);

    // The park's hazards idle on the wall clock; this scene loops several
    // balls at once, so they don't act a shot out.
    this.park._hazards?.update(now, null);
    pulseGlow(this.park.pulsingMaterials, now);
    if (this.look.bloom && this.composer) {
      this.composer.render();
      this.park.labelRenderer.render(this.scene, this.camera);
    } else {
      this.park._renderFrame(now, false);
    }
  }

  resize() {
    this.park.resize();
    this.composer?.setSize(this.container.clientWidth, this.container.clientHeight);
  }

  // --- bloom ---------------------------------------------------------------

  enableBloom() {
    if (!this.composer) {
      const size = new THREE.Vector2();
      this.renderer.getSize(size);
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(size, 0.45, 0.5, 0.7);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }
  }

  /** @param {string} name  the stadium's name  @param {object} json  its data (see tools/export_assets.mjs) */
  setStadium(name, json) {
    this.park.setStadium(name, json);
  }

  // --- hits ----------------------------------------------------------------

  /**
   * Show simulated hits, each with its ball looping along it.
   * @param {{ paths: { points: number[][], final: number[], maxHeightPoint: number[] }[] }} sim
   * @param {{ actualLanding?: number[] | null, landings?: number[][] }} [extras]
   *   where the real hit landed ([x, z]), and a cloud of other landings to dot in
   */
  setHit(sim, { actualLanding = null, landings = [] } = {}) {
    this.disposeGroup(this.hitGroup);
    this.animatedBalls = [];
    this.impacts = [];
    this.apexLine = null;
    this.lastLanding = null;

    sim.paths.forEach((path, idx) => {
      const color = PATH_COLORS[idx % PATH_COLORS.length];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(path.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      this.hitGroup.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: sim.paths.length > 1 ? color : this.park._theme().lineGlow })));

      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTexture,
        color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      }));
      glow.scale.set(2.2, 2.2, 1);
      ball.add(glow);
      this.hitGroup.add(ball);

      // Comet trail: preallocated line strip, head at the ball, vertex colors
      // fading to black under additive blending.
      const trailPositions = new Float32Array(TRAIL_LEN * 3);
      const trailColors = new Float32Array(TRAIL_LEN * 3);
      const c = new THREE.Color(color);
      for (let i = 0; i < TRAIL_LEN; i++) {
        const f = Math.pow(1 - i / TRAIL_LEN, 1.5);
        trailColors[i * 3] = c.r * f;
        trailColors[i * 3 + 1] = c.g * f;
        trailColors[i * 3 + 2] = c.b * f;
      }
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
      trailGeo.setDrawRange(0, 0);
      const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      trail.frustumCulled = false;
      trail.visible = this.look.trail;
      this.hitGroup.add(trail);

      this.animatedBalls.push({
        mesh: ball,
        points: path.points,
        lastIdx: 0,
        color,
        trail,
        trailPositions
      });

      const [fx, , fz] = path.final;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 32), new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(fx, 0.03, fz);
      this.hitGroup.add(ring);
    });

    const main = sim.paths[0];
    if (main) {
      // Scene coords: the hit group lives in the X-mirrored world.
      this.lastLanding = new THREE.Vector3(-main.final[0], 0, main.final[2]);
      // If the user is on the landing cam, glide to the new landing spot.
      if (this.preset === 'landing')
        this.setCameraPreset('landing');

      // Apex drop-line for the main path.
      const [mx, my, mz] = main.maxHeightPoint;
      if (my > 2) {
        const apexGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(mx, my, mz),
          new THREE.Vector3(mx, 0.05, mz)
        ]);
        this.apexLine = new THREE.Line(apexGeo, new THREE.LineDashedMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.55,
          dashSize: 0.9,
          gapSize: 0.7
        }));
        this.apexLine.computeLineDistances();
        this.apexLine.visible = this.look.apexMarker;
        this.hitGroup.add(this.apexLine);
      }
    }

    // Actual landing spot from the stored event, for comparison with what-ifs.
    if (actualLanding) {
      const [ax, az] = actualLanding;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 4), new THREE.MeshBasicMaterial({
        color: 0xe60012,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.set(ax, 0.05, az);
      this.hitGroup.add(ring);
    }

    if (landings.length > 0) {
      const geo = new THREE.BufferGeometry().setFromPoints(landings.map((p) => new THREE.Vector3(p[0], Math.max(p[1], 0.05), p[2])));
      this.hitGroup.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff4c8, size: 0.35 })));
    }
  }

  updateTrail(ball, idx) {
    const n = Math.min(idx + 1, TRAIL_LEN);
    for (let i = 0; i < n; i++) {
      const p = ball.points[idx - i];
      ball.trailPositions[i * 3] = p[0];
      ball.trailPositions[i * 3 + 1] = p[1];
      ball.trailPositions[i * 3 + 2] = p[2];
    }
    const geo = ball.trail.geometry;
    geo.setDrawRange(0, n);
    geo.getAttribute('position').needsUpdate = true;
  }

  // --- impact effects ------------------------------------------------------

  spawnImpact(at, color, now) {
    const [x, , z] = at;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 32), new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.08, z);

    const count = 20;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = 0.3;
      pos[i * 3 + 2] = z;
      const az = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 3.5;
      vel[i * 3] = Math.cos(az) * sp;
      vel[i * 3 + 1] = 4 + Math.random() * 6;
      vel[i * 3 + 2] = Math.sin(az) * sp;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const particles = new THREE.Points(geo, new THREE.PointsMaterial({
      color,
      size: 0.3,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    particles.frustumCulled = false;

    this.hitGroup.add(ring, particles);
    this.impacts.push({ ring, particles, velocities: vel, born: now });
  }

  updateImpacts(now) {
    const RING_LIFE = 600;
    const PART_LIFE = 800;
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const fx = this.impacts[i];
      const age = now - fx.born;
      if (age > Math.max(RING_LIFE, PART_LIFE)) {
        this.hitGroup.remove(fx.ring, fx.particles);
        fx.ring.geometry.dispose();
        fx.ring.material.dispose();
        fx.particles.geometry.dispose();
        fx.particles.material.dispose();
        this.impacts.splice(i, 1);
        continue;
      }
      const rt = Math.min(age / RING_LIFE, 1);
      const s = 1 + 6 * rt;
      fx.ring.scale.set(s, s, 1);
      fx.ring.material.opacity = 0.9 * (1 - rt);

      const pt = Math.min(age / PART_LIFE, 1);
      const posAttr = fx.particles.geometry.getAttribute('position');
      const dt = 1 / 60;
      for (let j = 0; j < posAttr.count; j++) {
        fx.velocities[j * 3 + 1] -= 20 * dt;
        posAttr.setXYZ(j, posAttr.getX(j) + fx.velocities[j * 3] * dt, Math.max(posAttr.getY(j) + fx.velocities[j * 3 + 1] * dt, 0.05), posAttr.getZ(j) + fx.velocities[j * 3 + 2] * dt);
      }
      posAttr.needsUpdate = true;
      fx.particles.material.opacity = 1 - pt;
    }
  }

  // --- trajectory bundles --------------------------------------------------

  // Many arcs at once, for comparing a whole population of contacts rather
  // than replaying one. buildHit() gives every path its own ball, comet trail
  // and landing ring, which is right for a single hit and ruinous for a
  // thousand — this packs the lot into one LineSegments and one Points object,
  // so the cost is two draw calls no matter how many contacts are shown.
  /**
   * @param {{ points: number[][], color: number }[]} arcs
   * @param {{ opacity?: number, landingMarkers?: boolean }} [opts]
   */
  buildTrajectoryBundle(arcs, opts = {}) {
    this.disposeGroup(this.bundleGroup);
    if (arcs.length === 0)
      return;

    let segments = 0;
    for (const arc of arcs)
      segments += Math.max(0, arc.points.length - 1);
    if (segments === 0)
      return;

    const positions = new Float32Array(segments * 6);
    const colors = new Float32Array(segments * 6);
    const landings = new Float32Array(arcs.length * 3);
    const landingColors = new Float32Array(arcs.length * 3);
    const scratch = new THREE.Color();

    let s = 0;
    arcs.forEach((arc, arcIndex) => {
      scratch.set(arc.color);
      for (let i = 0; i < arc.points.length - 1; i++) {
        const a = arc.points[i];
        const b = arc.points[i + 1];
        positions.set(a, s * 6);
        positions.set(b, s * 6 + 3);
        // Fade each arc toward its landing so overlapping paths still read
        // as individual flights rather than a solid mat of colour.
        const fade = 0.45 + 0.55 * (i / Math.max(1, arc.points.length - 2));
        colors[s * 6] = scratch.r * fade;
        colors[s * 6 + 1] = scratch.g * fade;
        colors[s * 6 + 2] = scratch.b * fade;
        colors[s * 6 + 3] = scratch.r * fade;
        colors[s * 6 + 4] = scratch.g * fade;
        colors[s * 6 + 5] = scratch.b * fade;
        s += 1;
      }
      const last = arc.points[arc.points.length - 1];
      landings.set(last, arcIndex * 3);
      landingColors[arcIndex * 3] = scratch.r;
      landingColors[arcIndex * 3 + 1] = scratch.g;
      landingColors[arcIndex * 3 + 2] = scratch.b;
    });

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    lineGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.bundleGroup.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: opts.opacity ?? 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })));

    if (opts.landingMarkers !== false) {
      const pointGeo = new THREE.BufferGeometry();
      pointGeo.setAttribute('position', new THREE.BufferAttribute(landings, 3));
      pointGeo.setAttribute('color', new THREE.BufferAttribute(landingColors, 3));
      this.bundleGroup.add(new THREE.Points(pointGeo, new THREE.PointsMaterial({
        size: 1.1,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        sizeAttenuation: true
      })));
    }
  }

  clearTrajectoryBundle() {
    this.disposeGroup(this.bundleGroup);
  }

  // --- overlays ------------------------------------------------------------

  // Concentric distance rings from home plate, labeled in the current units.
  buildDistanceRings() {
    this.disposeGroup(this.overlayGroup);
    if (!this.look.distanceRings)
      return;
    const rings = this.useFeet
      ? [100, 200, 300].map((ft) => ({ r: ft / METERS_TO_FEET, label: `${ft} ft` }))
      : [30, 60, 90].map((m) => ({ r: m, label: `${m} m` }));
    for (const { r, label } of rings) {
      const pts = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0.1, Math.sin(a) * r));
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 }));
      this.overlayGroup.add(line);

      const sprite = makeLabelSprite(label, 1.8);
      sprite.material.opacity = 0.55;
      sprite.position.set(0, 0.8, r + 2);
      this.overlayGroup.add(sprite);
    }
  }

  /**
   * Mark where fielders stand.
   * @param {Record<string, number[]>} positions  label to [x, y, z], game coordinates
   */
  setFielders(positions) {
    this.disposeGroup(this.fielderGroup);
    for (const [label, [gx, gy, gz]] of Object.entries(positions)) {
      const x = -gx; // mirror to match the flipped world group
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.6, 28), new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, gy + 0.12, gz);
      this.fielderGroup.add(ring);

      const sprite = makeLabelSprite(label, 2.3);
      sprite.position.set(x, gy + 2.2, gz);
      this.fielderGroup.add(sprite);
    }
    this.fielderGroup.visible = this.look.fielderMarkers;
  }

  // --- teardown ------------------------------------------------------------

  disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry)
        obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          // Only textures the material owns; the ball-glow texture is shared.
          if (m.userData?.ownsMap && m.map)
            m.map.dispose();
          m.dispose();
        }
      }
    });
    group.clear();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    for (const group of [this.hitGroup, this.bundleGroup, this.fielderGroup, this.overlayGroup]) this.disposeGroup(group);
    this.glowTexture.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.controls.dispose();
    this.park.dispose();
    this.labels.remove();
  }
}

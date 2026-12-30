// sta_c1.c uses 60 Hz ticks. PyRio owns ball eligibility and collisions.
// Sample each effect by frame so a skipped draw or a seek doesn't shift it.
import * as T from 'three';
import { castleBlock } from './castle.js';

const degrees = Math.PI / 180;
const up = new T.Vector3(0, 1, 0);

// Bake the windup/landing pairs once. Old replays may only contain "slam".
export function slamTimeline(spec, events) {
  const s = spec.slam,
    home = spec.pos[1],
    top = home + s.rise;
  const cycles = [];
  for (const e of events) {
    if (e.result === 'slam') {
      const fall = e.fall || 3;
      // The last windup tick changes state without moving.
      const drop = e.frame + s.riseFrames + 1;
      cycles.push({ start: e.frame, fall, drop, land: drop + Math.ceil((top - s.floorY) / fall) });
    } else if (e.result === 'land' && cycles.length) cycles.at(-1).land = e.frame;
  }
  return cycles;
}

export function buildThwomp(spec, ctx) {
  ctx.resting ??= castleBlock(ctx.shadows, ctx.castleSurfaces, false);
  ctx.angry ??= castleBlock(ctx.shadows, ctx.castleSurfaces, true);
  const block = new T.Group();
  block.name = 'castle-thwomp';
  const resting = ctx.resting.clone(),
    angry = ctx.angry.clone();
  angry.visible = false;
  block.add(resting, angry);
  block.position.set(...spec.pos);
  block.rotation.y = spec.yaw * degrees;
  const home = spec.pos[1],
    s = spec.slam,
    top = home + s.rise;
  // thwomp_setFaceTexture changes back only when the return step
  // checks that the previous tick reached the perch.
  const returned = s.holdFrames + Math.ceil((home - s.floorY) / s.returnSpeed) + 1;
  let cycles = [];
  return {
    object: block,
    prepare(events) {
      cycles = slamTimeline(spec, events);
      return cycles.length ? cycles.at(-1).land + Math.max(60, returned) : 0;
    },
    idle(_, frame) {
      block.position.y = home;
      resting.visible = true;
      angry.visible = false;
      if (frame == null) return;
      const tick = Math.floor(frame);
      for (let i = cycles.length - 1; i >= 0; i--) {
        const { start, drop, fall, land } = cycles[i];
        if (tick < start) continue;
        angry.visible = tick < land + returned;
        resting.visible = !angry.visible;
        if (tick <= drop) block.position.y = Math.min(top, home + (s.rise * (tick - start)) / s.riseFrames);
        else if (tick < land) block.position.y = Math.max(s.floorY, top - fall * (tick - drop));
        else
          block.position.y = Math.min(
            home,
            s.floorY + s.returnSpeed * Math.max(0, tick - land - s.holdFrames),
          );
        ctx.castle.impact(spec, tick - land, drop - land);
        break;
      }
    },
  };
}

// Distributed around the collision point, as in thwomp_smokeRelated.
// The smoke, sparks and trailing embers share one dynamic billboard batch.
function particles(capacity) {
  const plane = new T.PlaneGeometry(1, 1);
  const geometry = new T.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  const centers = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  const inks = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('centerSize', centers);
  geometry.setAttribute('ink', inks);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
     attribute vec4 centerSize, ink;
     varying vec2 local;
     varying vec4 tint;
     void main(){
       vec4 p = modelViewMatrix * vec4(centerSize.xyz,1.);
       p.xy += position.xy * centerSize.w;
       gl_Position = projectionMatrix * p;
       local = position.xy * 2.;
       tint = ink;
     }`,
    fragmentShader: `
     varying vec2 local;
     varying vec4 tint;
     void main(){
       float w = max(0.,1.-dot(local,local));
       gl_FragColor = vec4(tint.rgb, tint.a * w*w);
       #include <colorspace_fragment>
     }`,
  });
  const mesh = new T.Mesh(geometry, mat);
  mesh.name = 'castle-particles';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  let n = 0;
  return {
    mesh,
    add(x, y, z, size, r, g, b, a) {
      if (size <= 0 || a <= 0) return;
      centers.setXYZW(n, x, y, z, size);
      inks.setXYZW(n++, r, g, b, a);
    },
    finish() {
      mesh.visible = n > 0;
      geometry.instanceCount = n;
      if (n) centers.needsUpdate = inks.needsUpdate = true;
      n = 0;
    },
  };
}

function fireMaterial() {
  const material = new T.MeshBasicMaterial({ toneMapped: false });
  // The leading end of entry 22/8 is yellow, fading to red around the tail.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 flame;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nflame = normal;');
    shader.fragmentShader =
      'varying vec3 flame;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     float band = flame.y + .095*sin(flame.x*19. + flame.y*4.) + .08*cos(flame.z*16.);
     vec3 body = mix(vec3(.97,.017,.001),vec3(1.,.37,.006),smoothstep(-.68,.14,band));
     diffuseColor.rgb=mix(body,vec3(1.,.91,.24),smoothstep(.15,.96,band));
   `,
      );
  };
  return material;
}

// One translucent tube per airborne fireball, drawn in one batch. Each
// cross-section samples the earlier position and tangent of the same arc.
function fireTrails(capacity) {
  const tube = new T.CylinderGeometry(1, 1, 1, 10, 9, true);
  const geometry = new T.InstancedBufferGeometry();
  geometry.index = tube.index;
  geometry.setAttribute('position', tube.attributes.position);
  const origins = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  const motion = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  geometry.setAttribute('origin', origins);
  geometry.setAttribute('motion', motion);
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
      attribute vec4 origin, motion;
      varying vec3 flame;
      varying float facing;
      void main(){
        float age=.5-position.y;
        float t=age*min(22.,origin.w);
        vec3 v=motion.xyz;
        // Include the 2.5 m nozzle offset even near the apex, where
        // the horizontal velocity alone leaves a gap to the embers.
        vec3 center=origin.xyz-v*t-normalize(v)*2.5*age;
        center.y-=.5*motion.w*t*(t+1.);
        v.y+=motion.w*t;
        vec3 tangent=normalize(v);
        vec3 u=normalize(vec3(v.z,0.,-v.x));
        vec3 radial=u*position.x+cross(u,tangent)*position.z;
        float radius=1.25*(1.-.21*age-.42*age*age*age);
        vec4 eye=modelViewMatrix*vec4(center+radial*radius,1.);
        facing=abs(dot(normalize(normalMatrix*radial),normalize(-eye.xyz)));
        flame=vec3(position.xz,age);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying vec3 flame;
      varying float facing;
      void main(){
        float t=flame.z+.07*sin(11.*flame.x+5.*flame.y+7.*flame.z);
        float heat=(1.-smoothstep(.05,.91,t))*(.32+.68*facing);
        vec3 c=mix(vec3(.86,.02,.001),vec3(1.,.51,.008),heat);
        gl_FragColor=vec4(c,(1.-smoothstep(.15,1.,t))*(.30+.54*facing));
        #include <colorspace_fragment>
      }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.name = 'castle-trails';
  mesh.renderOrder = 2;
  let n = 0;
  return {
    mesh,
    add({ x, y, z, f, vx, vy, vz, gravity }) {
      if (f < 1) return;
      origins.setXYZW(n, x, y, z, f);
      motion.setXYZW(n++, vx, vy, vz, gravity);
    },
    finish() {
      mesh.visible = n > 0;
      geometry.instanceCount = n;
      if (n) origins.needsUpdate = motion.needsUpdate = true;
      n = 0;
    },
  };
}

// castleFireball_update advances position BEFORE subtracting gravity. The shot
// doesn't contain the console RNG state, so keep a repeatable stream per vent.
export function fireSchedule(spec, index, channelHeight) {
  let seed, start, vx, vz, end, previous, nextStart;
  function random(n) {
    seed = (seed * 5 + 1) % 32768;
    return seed % n;
  }
  function launch() {
    start = nextStart;
    const a = (spec.angleBase + random(spec.angleSpread)) * degrees;
    const speed = spec.speeds[random(spec.speeds.length)];
    vx = speed * Math.cos(a);
    vz = speed * Math.sin(a);
    random(spec.maxIdle); // launch roll is replaced when FLAME_ENDED resets
    // The grates are solid at y=0. For a side launch, check the swept
    // arc against the actual channel floor and bank each descending tick.
    const b = spec.launchVy + 0.5 * spec.gravity;
    const crosses = (height) =>
      Math.ceil((b + Math.sqrt(b * b - 2 * spec.gravity * (height - spec.pos[1]))) / spec.gravity);
    end = start + crosses(0);
    if (spec.pos[2] < 40) {
      const limit = start + crosses(-4);
      while (end < limit) {
        const t = end - start;
        const floor = channelHeight?.(spec.pos[0] + vx * t, spec.pos[2] + vz * t) ?? -4;
        if (spec.pos[1] + t * (b - 0.5 * spec.gravity * t) <= floor) break;
        end++;
      }
    }
    nextStart = end + 3 + random(spec.maxIdle);
  }
  const flight = {};
  return (frame) => {
    if (!Number.isFinite(frame)) return null;
    if (seed === undefined || frame < previous) {
      seed = 113 + index * 137;
      start = undefined;
      nextStart = 1 + random(spec.maxIdle);
    }
    previous = frame;
    while (frame >= nextStart) launch();
    if (start === undefined || frame >= end + 20) return null;
    const f = Math.min(frame, end) - start;
    flight.f = f;
    flight.age = frame - end;
    flight.x = spec.pos[0] + vx * f;
    flight.y = spec.pos[1] + spec.launchVy * f - 0.5 * spec.gravity * f * (f - 1);
    flight.z = spec.pos[2] + vz * f;
    flight.vx = vx;
    flight.vy = spec.launchVy - f * spec.gravity;
    flight.vz = vz;
    flight.gravity = spec.gravity;
    return flight;
  };
}

export function castleEffects(specs, group, glow, channelHeight) {
  const vents = specs.filter((s) => s.kind === 'fireGrate');
  const guards = specs.filter((s) => s.kind === 'thwomp');
  if (!guards.length && !vents.length) return null;
  const fx = particles(guards.length * 12 + vents.length * 24);
  const trails = fireTrails(vents.length);
  group.add(fx.mesh, trails.mesh);
  const geometry = new T.SphereGeometry(1.4, 14, 10);
  const material = fireMaterial();
  const velocity = new T.Vector3();
  const fires = vents.map((spec, index) => {
    const ball = new T.Mesh(geometry, material);
    ball.name = spec.id;
    ball.visible = false;
    group.add(ball);
    glow.push(ball);
    return { ball, sample: fireSchedule(spec, index, channelHeight) };
  });
  let shake = false;
  const offset = new T.Vector3();
  let shifted;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  function impact(spec, age, drop) {
    if (age >= 0 && age < 60) shake = true;
    if (age < Math.max(-4, drop + 1) || age >= 30) return;
    const [x, , z] = spec.pos;
    for (let i = 0; i < 12; i++) {
      const a = (spec.yaw + 30 * i) * degrees;
      const f = age - Math.floor(i / 4);
      const radius = 4.2 + 0.35 * f;
      const y = spec.slam.floorY + 0.5 + ((i * 7) % 3) * 0.65 + Math.max(0, f) * 0.055;
      const size = (6 + (i % 3)) * T.MathUtils.clamp((f + 4) / 12, 0, 1);
      fx.add(
        x + radius * Math.cos(a),
        y,
        z + radius * Math.sin(a),
        size,
        0.49,
        0.41,
        0.33,
        0.49 * Math.min(1, (30 - age) / 14),
      );
    }
  }
  function showFire({ ball, sample }, frame) {
    const flight = frame == null ? null : sample(frame);
    ball.visible = !!flight && flight.age < 0;
    if (!flight) return;
    const { x, y, z, f, vx, vy, vz, age, gravity } = flight;
    if (age >= 0) {
      for (let i = 0; i < 24; i++) {
        const tick = age - Math.floor(i / 6);
        if (tick < 0 || tick >= 16) continue;
        const a = 2.4 * i,
          radius = tick * (0.18 + (i % 5) * 0.053);
        fx.add(
          x + radius * Math.cos(a),
          y + tick * (0.12 + (i % 4) * 0.12),
          z + radius * Math.sin(a),
          4.4 - 0.275 * tick,
          1,
          0.26,
          0.008,
          1 - tick / 17,
        );
      }
      return;
    }
    trails.add(flight);
    ball.position.set(x, y, z);
    ball.quaternion.setFromUnitVectors(up, velocity.set(vx, vy, vz).normalize());
    fx.add(x, y, z, 7, 1, 0.21, 0.007, 0.39);
    // Seven embers, staggered by four ticks, growing then cooling in place.
    for (let i = 0; i < 7; i++) {
      if (f < i * 4) break;
      const t = (f - i * 4) % 32;
      const dy = vy + gravity * t;
      const a = 2.4 * i + Math.floor((f - i * 4) / 32);
      const w = Math.min(t, 32 - t) / 16;
      // The trail emitter sits 2.5 m behind the rotated head.
      const back = 2.5 / Math.hypot(vx, dy, vz);
      fx.add(
        x - vx * (t + back) + 0.91 * Math.cos(a),
        y - dy * (t + back) + 0.5 * gravity * t * (t - 1),
        z - vz * (t + back) + 0.91 * Math.sin(a),
        3.45 * w,
        1,
        0.05 + 0.46 * w,
        0.006,
        w,
      );
    }
  }
  return {
    impact,
    begin() {
      shake = false;
    },
    finish(frame) {
      const tick = frame == null ? null : Math.floor(frame);
      for (const fire of fires) showFire(fire, tick);
      fx.finish();
      trails.finish();
      // thwomp_screenShake translates eye AND target in the camera plane.
      // A second impact restarts the 60 ticks without adding amplitudes.
      if (shake) {
        let seed = Math.imul(tick + 1, 0x45d9f3b);
        const jitter = () => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return (((seed >>> 16) % 20) - 10) / 17;
        };
        offset.set(jitter(), jitter(), 0);
      }
    },
    cameraFor(camera) {
      if (!shake || reduced?.matches) return camera;
      if (shifted?.type !== camera.type) shifted = camera.clone(false);
      shifted.copy(camera, false);
      shifted.position.add(velocity.copy(offset).applyQuaternion(camera.quaternion));
      shifted.updateMatrixWorld();
      return shifted;
    },
  };
}

// Wario Palace props. Local +X is the direction of the Chomp's bite.
// Positions, collision sizes, headings and event timing come from the park sheet.
import * as T from 'three';
import { batch } from './batch.js';

const rad = T.MathUtils.degToRad;

function shade(radius) {
  const shadow = new T.Mesh(
    new T.CircleGeometry(radius, 24),
    new T.MeshBasicMaterial({ color: '#3d2117', transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.055;
  return shadow;
}

// Entry 23 sections 2 and 4 put the eyes on the sides and wrap a single
// interlocking row of teeth around the front hemisphere. Draw in local
// coordinates so neither the face nor the jaw needs a separate decal mesh.
function enamel(radius, opening) {
  const material = new T.MeshBasicMaterial({ color: '#121723' });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.opening = opening;
    shader.vertexShader =
      'varying vec3 enamelPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nenamelPos=normal;');
    shader.fragmentShader =
      'varying vec3 enamelPos;\nuniform float opening;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      vec3 p=normalize(enamelPos);
      float a=abs(atan(p.z,p.x));
      float aa=clamp(fwidth(p.y)*.64,.002,.09);
      vec3 ink=vec3(.002,.004,.009);
      vec3 shell=ink+vec3(.013,.022,.043)*smoothstep(-.04,.86,p.y);
      shell+=vec3(.056,.078,.113)*pow(max(0.,dot(p,normalize(vec3(.52,.81,.29)))),38.);
      float taper=sqrt(max(0.,1.-pow(min(1.,a/1.59),2.)));
      float halfMouth=.31*taper;
      float y=p.y+.019;
      float gap=opening*.166*taper;
      float saw=(abs(fract(a*1.64+.5)-.5)*4.-1.)*halfMouth*.92;
      float edge=abs(y)-halfMouth-gap;
      vec3 ivory=mix(vec3(.54,.55,.65),vec3(1.14,1.12,1.06),smoothstep(0.,.15,abs(y-saw)-gap));
      ivory*=.71+.29*smoothstep(.0,.075,-edge);
      ivory=mix(vec3(.088,.105,.15),ivory,1.-smoothstep(-.025-aa,-.025+aa,edge));
      ivory=mix(ivory,vec3(.052,.009,.014),1.-smoothstep(gap-aa,gap+aa,abs(y-saw)));
      shell=mix(shell,ivory,(1.-smoothstep(-aa,aa,edge))*(1.-smoothstep(1.54,1.59,a)));
      vec2 uv=vec2(a-1.286,asin(p.y)-.494);
      float eye=length(uv*vec2(.91,1.));
      vec3 lens=mix(ink,vec3(1.16),smoothstep(.134-aa,.134+aa,eye));
      lens=mix(lens,vec3(1.2),1.-smoothstep(.038-aa,.038+aa,length(uv-vec2(-.044,.044))));
      diffuseColor.rgb=mix(shell,lens,1.-smoothstep(.238-aa,.238+aa,eye));
    `,
      );
  };
  return new T.Mesh(new T.SphereGeometry(radius, 28, 18), material);
}

export function buildChomp(spec) {
  const g = new T.Group();
  g.name = spec.id;
  const { bite, lunge, stake, pos } = spec;
  const opening = { value: 0 };
  const head = enamel(bite.radius, opening);
  head.name = 'palace-chomp';
  const shadow = shade(bite.radius * 0.96);
  const iron = new T.MeshStandardMaterial({ color: '#555363', roughness: 0.42, metalness: 0.24 });
  // Seven links per pen, as in sta_c2. Share geometry and upload only
  // their transforms. The last links drape behind the head at rest.
  const links = new T.InstancedMesh(new T.TorusGeometry(0.47, 0.145, 6, 12).scale(1.99, 1, 1), iron, 7);
  links.frustumCulled = false;
  // Entry 14 Group01, primitives 109 and 117. The metal eye and
  // timber jamb flank the opening, separate from the chain anchor.
  const fixture = batch();
  // The collision wall projects farther into the opening than the
  // decorative one. Mount the eye just inside its exposed corner.
  const side = Math.sign(pos[0]),
    eyeX = side * 51.71;
  fixture.put(new T.CylinderGeometry(0.5, 0.68, 2.4, 8), '#4b4340', stake[0], 1.2, stake[2]);
  fixture.put(new T.CylinderGeometry(0.39, 0.48, 4.3, 9), '#785739', eyeX, 2.15, 46.05);
  fixture.put(new T.CylinderGeometry(1, 1, 1, 9), '#a77f51', eyeX, 2.5, 46.05);
  fixture.put(new T.TorusGeometry(0.99, 0.34, 6, 10), '#775943', eyeX, 5.16, 46.05, side * 1.17);
  fixture.put(new T.CylinderGeometry(0.68, 0.48, 6, 9), '#ce9551', side * 53.39, 3, 32.53);
  const stakeMesh = fixture.finish('palace-posts', false);
  g.add(head, shadow, links, stakeMesh);
  const pivot = new T.Object3D();
  const rest = rad(spec.yaw);
  let atRest = false;
  function pose(x, y, z, yaw, open) {
    atRest = false;
    head.position.set(x, y + bite.centerY, z);
    head.rotation.y = yaw;
    opening.value = open;
    shadow.position.set(x, 0.055, z);
    shadow.scale.setScalar(1 - 0.08 * y);
    const dx = x - stake[0],
      dz = z - stake[2];
    const heading = Math.atan2(-dz, dx);
    const length = Math.max(0.01, Math.hypot(dx, dz) - bite.radius + 0.4);
    const sag = Math.max(0.4, 3.8 - length * 0.29);
    for (let i = 0; i < 7; i++) {
      const u = (i + 0.5) / 7;
      const h = 1.6 + (head.position.y - 1.6) * u - 4 * sag * u * (1 - u);
      const height = Math.max(0.62, h);
      const pitch = h <= 0.62 ? 0 : Math.atan2(head.position.y - 1.6 - 4 * sag * (1 - 2 * u), length);
      pivot.position.set(
        stake[0] + length * u * Math.cos(heading),
        height,
        stake[2] - length * u * Math.sin(heading),
      );
      pivot.rotation.set(((i % 2) * Math.PI) / 2, heading, pitch, 'YZX');
      pivot.updateMatrix();
      links.setMatrixAt(i, pivot.matrix);
    }
    links.instanceMatrix.needsUpdate = true;
  }
  // Reconstruct from the event on each seek. The outbound hops match
  // pyrio's _Chomp. After contact or a taut chain the game hops home.
  function play(frame, events) {
    const attack = events.find((e) => e.result === 'lunge');
    if (!attack || frame < attack.frame) return reset();
    // A body collision can deflect the ball before the bite sphere fires.
    const hit = events.find(
      (e) => (e.result === 'bite' || e.surface === 'chain chomp') && e.frame >= attack.frame,
    );
    const angle = Math.atan2(attack.pos[2] - pos[2], attack.pos[0] - pos[0]);
    const ux = Math.cos(angle),
      uz = Math.sin(angle);
    const age = Math.floor(frame - attack.frame);
    let x = pos[0],
      y = 0,
      z = pos[2],
      vy = lunge.hopVy;
    let out = 0,
      back = 0;
    while (out < age && (!hit || attack.frame + out < hit.frame)) {
      const nx = x + ux * lunge.speed,
        nz = z + uz * lunge.speed;
      if (Math.hypot(nx - stake[0], nz - stake[2]) > lunge.maxChain) break;
      x = nx;
      z = nz;
      out++;
      y = Math.max(0, y + vy);
      vy -= lunge.gravity;
      if (y <= 0 && vy < 0) vy = 0.2;
    }
    let distance = out * lunge.speed;
    if (age > out) {
      vy = 0.2;
      for (; back < age - out; back++) {
        distance = Math.max(0, distance - 0.15);
        y = Math.max(0, y + vy);
        vy -= lunge.gravity;
        if (y === 0 && vy < 0) {
          if (distance === 0) return reset();
          vy = 0.2;
        }
      }
    }
    const yaw =
      -angle +
      (back ? Math.atan2(Math.sin(rest + angle), Math.cos(rest + angle)) * Math.min(1, back / 10) : 0);
    const open =
      Math.min(1, age / 5, hit ? Math.max(0, (hit.frame - frame) / 3) : 1) * Math.max(0, 1 - back / 4);
    pose(pos[0] + ux * distance, y, pos[2] + uz * distance, yaw, open);
  }
  const reset = () => {
    if (atRest) return;
    pose(...pos, rest, 0);
    atRest = true;
  };
  reset();
  // Playback may switch directly back to the live, event-free view.
  const idle = (_, frame) => {
    if (frame == null) reset();
  };
  return { object: g, idle, reset, play };
}

// Flat silhouettes for the stepped wing tips, painted bands and crest.
function feather(coords) {
  const pts = coords.map(([x, y]) => new T.Vector2(x, y));
  const geo = new T.BufferGeometry().setFromPoints(pts);
  geo.setIndex(T.ShapeUtils.triangulateShape(pts, []).flat());
  geo.computeVertexNormals();
  return geo;
}

// Prop 23/11 has separate upper and lower pivots. Model the bird facing
// local +Z as in the editor and reflect the placement into field space.
function weatherVane() {
  const bird = batch(),
    rotor = batch();
  const { put } = bird;
  const brown = '#9d5021',
    gold = '#ffbc14';
  put(new T.CylinderGeometry(0.34, 0.49, 0.72, 10), brown, 0, -0.84, 0);
  put(new T.CylinderGeometry(0.32, 0.4, 0.23, 10), '#fff9dc', 0, -0.45, 0);
  const neck = new T.CatmullRomCurve3([
    new T.Vector3(0, -0.4, 0),
    new T.Vector3(0, 0.04, -0.16),
    new T.Vector3(0, 0.42, -0.39),
    new T.Vector3(0, 0.93, -0.15),
  ]);
  put(new T.TubeGeometry(neck, 8, 0.076, 6, false), '#ffba8a', 0, 0, 0);
  put(new T.SphereGeometry(0.52, 10, 7).scale(0.96, 1, 0.98), brown, 0, 1.07, 0.12);
  for (const sign of [-1, 1]) {
    put(new T.SphereGeometry(0.248, 10, 7), '#0cb989', sign * 0.216, 1.433, 0.36);
    put(new T.SphereGeometry(0.16, 9, 6).scale(1, 1, 0.53), '#11292c', sign * 0.21, 1.46, 0.565);
    put(new T.SphereGeometry(0.088, 8, 6), gold, sign * 0.21, 1.49, 0.624);
    const wing = [
      [0.31, -0.52],
      [0.68, -0.3],
      [0.68, 0.03],
      [1.25, 0.049],
      [1.8, 0.28],
      [2.16, 0.84],
      [2.63, 0.94],
      [2.51, 0.57],
      [2.24, 0.5],
      [2.34, 0.29],
      [2.11, 0.19],
      [2.16, 0.04],
      [1.47, -0.43],
      [1.31, -0.28],
      [1.27, -0.48],
      [1.09, -0.42],
      [1.01, -0.56],
      [0.76, -0.5],
      [0.38, -0.76],
    ];
    const band = [
      [0.71, -0.006],
      [1.24, 0.02],
      [1.77, 0.253],
      [2.15, 0.79],
      [2.28, 0.815],
      [1.88, 0.16],
      [1.25, -0.123],
      [0.71, -0.16],
    ];
    put(feather(wing).scale(sign, 1, 1), '#af722f', 0, 0, 0);
    for (const face of [-1, 1]) put(feather(band).scale(sign, 1, 1), '#779d9d', 0, 0, face * 0.012);
  }
  put(
    feather([
      [-0.05, 1.17],
      [0.65, 1.39],
      [0.5, 1.58],
      [0.6, 1.84],
      [0.32, 1.71],
      [0.19, 1.91],
      [-0.08, 1.47],
    ]),
    '#cf3518',
    0,
    0,
    0,
    Math.PI / 2,
  );
  for (const [y, length, r, tilt] of [
    [1.245, 1.42, 0.19, 0.11],
    [0.933, 1.16, 0.143, -0.11],
  ]) {
    put(new T.ConeGeometry(r, length, 7).rotateX(Math.PI / 2 - tilt), gold, 0, y, 0.51 + length / 2);
  }
  rotor.put(new T.CylinderGeometry(0.255, 0.255, 0.48, 10), '#efb524', 0, -1.44, 0);
  for (let i = 0; i < 4; i++) {
    const blade = feather([
      [-0.085, 0.1],
      [-0.23, 1.62],
      [-0.15, 1.97],
      [0.09, 2.02],
      [0.23, 1.76],
      [0.085, 0.1],
    ]);
    blade.rotateX(Math.PI / 2).rotateZ(0.24);
    rotor.put(blade, '#ffdd40', 0, -1.48, 0, (i * Math.PI) / 2 + Math.PI / 4);
  }
  return [bird.finish('palace-vane', false), rotor.finish('palace-rotor', false)];
}

// The two sand layers of props 23/13 and 23/15 share a 26.39 m
// silhouette. Blend the streaks in a single transparent pass on capture.
function sandColumn() {
  const profile = [
    [2.8, 0],
    [2.1, 1.5],
    [2.8, 4.2],
    [4.97, 7],
    [5.36, 10],
    [5.7, 15],
    [6.45, 21],
    [6.5, 26.39],
  ];
  const geo = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    28,
  );
  const mat = new T.MeshBasicMaterial({
    color: '#ffd98b',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  mat.forceSinglePass = true;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 dust;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ndust=vec2(uv.x*6.2831853,position.y);',
      );
    shader.fragmentShader =
      'varying vec2 dust;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float a=dust.x,h=dust.y;
      float sweep=sin(3.*a+1.27*h+.47*sin(a*2.-h*.45));
      float wisps=sin(5.*a+h*4.+sweep*2.);
      float grit=sin(13.*a+h*13.+wisps);
      float fade=(1.-smoothstep(14.,26.39,h))*smoothstep(0.,1.3,h);
      float band=smoothstep(.7,1.,sweep);
      diffuseColor.rgb*=.86+.28*band+.16*wisps;
      diffuseColor.a*=fade*(.142+.18*band+.049*wisps+.026*grit);
    `,
      );
  };
  const dust = new T.Mesh(geo, mat);
  dust.name = 'palace-sand';
  dust.visible = false;
  return dust;
}

export function buildTornado(spec) {
  const g = new T.Group();
  g.name = spec.id;
  const [x, y, z] = spec.pos;
  g.position.set(x, 0, z);
  const [bird, rotor] = weatherVane();
  const dust = sandColumn(),
    shadow = shade(1.84);
  shadow.material.opacity = 0.16;
  g.add(bird, rotor, dust, shadow);
  const rest = rad(x > 0 ? 210 : 150);
  // palaceNadoLogic advances the bob by .03 radians a frame. The
  // moving ball and the vane share the same direction during a hold.
  function idle(t, frame) {
    const f = frame ?? t * 60;
    bird.position.y = rotor.position.y = y + spec.bob * Math.sin((f % 210) * 0.03);
    rotor.rotation.y = f * 0.22;
    bird.rotation.y = rest;
    dust.visible = false;
  }
  function play(frame, events) {
    let angle = 0;
    for (const cap of events) {
      if (cap.type !== 'capture' || frame < cap.frame) continue;
      const release = events.find((e) => e.type === 'release' && e.frame >= cap.frame);
      const elapsed = frame - cap.frame;
      const coast = release ? T.MathUtils.clamp(frame - release.frame, 0, 150) : 0;
      const held = release ? Math.min(elapsed, release.frame - cap.frame) : elapsed;
      // Sum the game's linear 150-frame deceleration without advancing
      // state on the wall clock. Seeking to any frame gives the same yaw.
      angle += rad(spec.spin) * (cap.spin || 1) * (1 + held + coast - (coast * (coast + 1)) / 300);
      dust.visible = coast < 150;
      dust.material.opacity = 1 - coast / 150;
      dust.rotation.y = angle;
      bird.rotation.y = rest + angle;
    }
  }
  idle(0, 0);
  return { object: g, idle, play };
}

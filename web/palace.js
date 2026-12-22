// Wario Palace props. Local +X is the direction of the Chomp's bite.
// Positions, collision sizes, headings and event timing come from the park sheet.
import * as T from 'three';
import { chompMotion } from './chompMotion.js';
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

// Entry 23, sections 29–31. The game interpolates closed, part-open and
// open shapes. The lips rotate much farther than the crown. Use the same
// three poses for the shell, mouth lining and interlocking solid teeth.
function chompHead(radius) {
  const poses = [[], [], []],
    colors = [],
    index = [],
    bevel = [];
  const shell = new T.Color(0),
    lip = new T.Color('#202333'),
    gum = new T.Color('#8a2021'),
    throat = new T.Color('#350e19'),
    ivory = new T.Color('#fffaf0'),
    edge = new T.Color('#b7b4bf');
  const latitudes = [-90, -75, -60, -45, -23, 0, 23, 45, 60, 75, 90];
  const slices = latitudes.flatMap((a, i) => (i === 10 ? [a] : [a, (a + latitudes[i + 1]) / 2]));
  function vertex(lat, angles, depth, color) {
    const id = colors.length / 3;
    color.toArray(colors, colors.length);
    bevel.push(1);
    const r = radius * depth * Math.cos(rad(lat)),
      z = radius * depth * Math.sin(rad(lat));
    angles.forEach((a, k) => poses[k].push(r * Math.cos(rad(a)), r * Math.sin(rad(a)), z));
    return id;
  }
  function join(a, b) {
    for (let i = 1; i < a.length; i++) index.push(a[i - 1], b[i - 1], a[i], a[i], b[i - 1], b[i]);
  }
  for (const sign of [-1, 1]) {
    const angles = (a, b, c) => [sign * a, sign * b, sign * c];
    const rim = angles(18, 42, 53);
    let prev;
    for (const [a, b, c] of [
      [180, 180, 180],
      [165, 165, 165],
      [150, 150, 150],
      [135, 135, 135],
      [120, 120, 120],
      [105, 105, 105],
      [90, 91.5, 92],
      [68, 75, 78.5],
      [44, 59, 66],
      [18, 42, 53],
    ]) {
      const row = slices.map((lat) => vertex(lat, angles(a, b, c), 1, shell));
      if (prev) join(prev, row);
      prev = row;
    }
    // Keep the side hinges sealed. Each lip rolls inward to meet the
    // recessed red lining, leaving a real gap between the rows of teeth.
    const strip = (a, depth, color) => slices.map((lat) => vertex(lat, a, depth, color));
    const lips = strip(rim, 1, lip),
      inset = strip(rim, 0.94, lip);
    join(lips, inset);
    const root = strip(rim, 0.94, gum),
      inside = strip(rim, 0.46, throat);
    join(root, inside);
    join(inside, strip([0, 0, 0], 0.46, throat));
    const tip = angles(-17.6, 6.4, 17.4);
    for (let j = sign > 0 ? 2 : 1; j < latitudes.length - 1; j += 2) {
      const left = latitudes[j - 1],
        right = latitudes[j + 1],
        mid = latitudes[j];
      const base = [left, (left + right) / 2, right];
      const front = base.map((lat) => vertex(lat, rim, 0.963, ivory));
      const back = base.map((lat) => vertex(lat, rim, 0.891, edge));
      const point = vertex(mid, tip, 0.932, ivory),
        inner = vertex(mid, tip, 0.89, edge);
      bevel[front[0]] = bevel[front[2]] = bevel[point] = 0;
      for (let k = 1; k < 3; k++) {
        index.push(front[k - 1], front[k], point, back[k], back[k - 1], inner);
      }
      for (const k of [0, 2]) index.push(front[k], back[k], inner, front[k], inner, point);
    }
  }
  // Short forged socket on the back of the shell (prop 23/2). Its
  // centre follows the pinned end even while the head turns to retreat.
  let previous;
  for (const [x, r, tint] of [
    [-3.96, 1.47, '#414251'],
    [-4.42, 1.32, '#737585'],
    [-5.07, 1.03, '#343440'],
    [-5.07, 0.63, '#585967'],
    [-4.38, 0.57, '#131320'],
  ]) {
    const ring = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i * Math.PI) / 5;
      ring.push(colors.length / 3);
      for (const shape of poses) shape.push(x, r * Math.sin(a), r * Math.cos(a));
      new T.Color(tint).multiplyScalar(0.73 + 0.32 * Math.sin(a)).toArray(colors, colors.length);
      bevel.push(1);
    }
    if (previous) join(previous, ring);
    previous = ring;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('bevel', new T.Float32BufferAttribute(bevel, 1));
  geo.setAttribute('position', new T.Float32BufferAttribute(poses[0], 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.morphAttributes.position = poses.slice(1).map((data) => new T.Float32BufferAttribute(data, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const material = new T.MeshBasicMaterial({ color: '#121723', vertexColors: true, side: T.DoubleSide });
  const asleep = { value: false };
  const eyeTurn = { value: new T.Vector2(1, 0) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.eyeTurn = eyeTurn;
    shader.uniforms.asleep = asleep;
    shader.vertexShader =
      'attribute float bevel; varying float tooth; varying vec3 enamelPos;\n' +
      shader.vertexShader.replace(
        '#include <morphtarget_vertex>',
        '#include <morphtarget_vertex>\nenamelPos=transformed; tooth=bevel;',
      );
    shader.fragmentShader =
      'varying float tooth; varying vec3 enamelPos;\nuniform vec2 eyeTurn; uniform bool asleep;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      vec3 p=normalize(enamelPos);
      vec3 ink=vec3(.002,.004,.009);
      vec3 shell=ink+vec3(.013,.022,.043)*smoothstep(-.04,.86,p.y);
      shell+=vec3(.056,.078,.113)*pow(max(0.,dot(p,normalize(vec3(.52,.81,.29)))),38.);
      shell+=vec3(.039,.058,.093)*pow(max(0.,dot(p,normalize(vec3(-.81,.56,.3)))),30.);
      float width=clamp(fwidth(tooth),.01,.23);
      float enamel=.24+.76*smoothstep(.035-width,.115+width,tooth);
      p.xy=mat2(eyeTurn.x,-eyeTurn.y,eyeTurn.y,eyeTurn.x)*p.xy;
      vec2 uv=vec2(abs(atan(p.z,p.x))-1.286,asin(clamp(p.y,-1.,1.))-.494);
      float eye=length(uv*vec2(.91,1.));
      float aa=clamp(fwidth(eye)*.6,.002,.08);
      vec3 lens=mix(ink,vec3(1.16),smoothstep(.134-aa,.134+aa,eye));
      lens=mix(lens,vec3(1.2),1.-smoothstep(.038-aa,.038+aa,length(uv-vec2(-.044,.044))));
      if (asleep) {
        // fn_3_D1AC4 swaps eye 2 for eye 3, a dark crescent on white.
        float x=uv.x/.184;
        float lid=abs(uv.y+.046-.073*x*x)-.041*max(0.,1.-x*x);
        lens=mix(ink,vec3(1.16),smoothstep(-aa,aa,max(lid,abs(uv.x)-.184)));
      }
      diffuseColor.rgb=vColor.r>0. ? vColor.rgb*enamel : mix(shell,lens,1.-smoothstep(.238-aa,.238+aa,eye));
    `,
      );
  };
  const head = new T.Mesh(geo, material);
  // actor_util.c advances the looping tracks by half a key frame per tick.
  // Awake keys 0,3,5,10 and attack keys 0,2,4,6 address poses 0,1,2,0.
  function jaw(tick, { attacking, asleep: sleeping, waking } = {}) {
    asleep.value = !!sleeping;
    // Entry 23/31 tracks 2 and 3. The sleeping lips move between
    // 35.5 and 42 degrees over 100 keys. Waking holds pose 2.
    if (sleeping || waking) {
      const breath = 1 - Math.abs((tick % 200) / 100 - 1);
      const partial = sleeping ? (17.5 + 6.5 * breath) / 24 : 0;
      head.morphTargetInfluences[0] = partial;
      head.morphTargetInfluences[1] = waking ? 1 : 0;
      const angle = rad(waking ? 35 : 24 * partial);
      eyeTurn.value.set(Math.cos(angle), Math.sin(angle));
      return;
    }
    const t = (tick * 0.5) % (attacking ? 6 : 10);
    const mid = attacking ? 2 : 3,
      full = attacking ? 4 : 5,
      end = attacking ? 6 : 10;
    const partial = t < mid ? t / mid : Math.max(0, (full - t) / (full - mid));
    const wide = t < mid ? 0 : t < full ? (t - mid) / (full - mid) : (end - t) / (end - full);
    head.morphTargetInfluences[0] = partial;
    head.morphTargetInfluences[1] = wide;
    const angle = rad(24 * partial + 35 * wide);
    eyeTurn.value.set(Math.cos(angle), Math.sin(angle));
  }
  return { head, jaw };
}

// fn_3_D1848 and entry 23/7. Three camera-facing Zs, 30 ticks apart.
// Preserve the rising, rocking motion with a legible outline at field scale.
function sleepMarks() {
  const geo = new T.InstancedBufferGeometry();
  const plane = new T.PlaneGeometry(1, 1);
  geo.setIndex(plane.index);
  geo.setAttribute('position', plane.attributes.position);
  geo.instanceCount = 3;
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { frame: { value: 0 } },
    vertexShader: `
      uniform float frame;
      varying vec2 p;
      void main() {
        float age = frame - 30. * float(gl_InstanceID);
        float t = mod(age, 190.) / 100.;
        if (age < 0. || t >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
        float tilt = .26 * sin(t * 6.283185);
        float c = cos(tilt), s = sin(tilt);
        vec4 centre = modelViewMatrix * vec4(0., 0., 0., 1.);
        vec2 scale = vec2(.88, 1.) * (.55 + 1.3 * smoothstep(0.,1.,t));
        p = position.xy * 2.;
        centre.xy += vec2(.42 * sin(t * 6.283185), 7.5 * t) +
                     mat2(c,s,-s,c) * (position.xy * scale);
        gl_Position = projectionMatrix * centre;
      }
    `,
    fragmentShader: `
      varying vec2 p;
      float stroke(vec2 a, vec2 b) {
        vec2 u = b - a;
        return length(p - a - u * clamp(dot(p-a,u)/dot(u,u),0.,1.));
      }
      void main() {
        vec2 a=vec2(-.52,.62), b=vec2(.52,.62);
        float d=min(stroke(-b,b),min(stroke(a,b),stroke(-a,-b)));
        float aa=clamp(fwidth(d)*.55,.01,.2);
        vec3 color=mix(vec3(1.2),vec3(.016,.024,.061),smoothstep(.14-aa,.14+aa,d));
        gl_FragColor=vec4(color,1.-smoothstep(.245-aa,.245+aa,d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.forceSinglePass = true;
  geo.boundingSphere = new T.Sphere(new T.Vector3(), 10);
  const marks = new T.Mesh(geo, mat);
  marks.name = 'chomp-sleep';
  marks.visible = false;
  return marks;
}

export function buildChomp(spec) {
  const g = new T.Group();
  g.name = spec.id;
  const { bite, stake, pos } = spec;
  const { head, jaw } = chompHead(bite.radius);
  head.name = 'palace-chomp';
  head.userData.radius = bite.radius;
  const shadow = shade(bite.radius * 0.96);
  const iron = new T.MeshStandardMaterial({ color: '#555363', roughness: 0.42, metalness: 0.24 });
  // Seven links per pen, as in sta_c2. Share geometry and upload only
  // their transforms. The last links drape behind the head at rest.
  const links = new T.InstancedMesh(new T.TorusGeometry(0.46, 0.148, 6, 12).scale(2.08, 1, 1), iron, 7);
  links.name = 'palace-chain';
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
  const motion = chompMotion(spec);
  const marks = sleepMarks();
  marks.position.set(pos[0] + bite.radius * Math.cos(motion.home.yaw), 9, pos[2]);
  g.add(marks);
  const pivot = new T.Object3D(),
    a = new T.Vector3(),
    b = new T.Vector3();
  const dust = shade(1);
  dust.name = 'chomp-landing';
  dust.material.color.set('#ffd998');
  dust.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 sand;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsand=position.xy;');
    shader.fragmentShader =
      'varying vec2 sand;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float r=length(sand);
      float a=atan(sand.y,sand.x);
      float puffs=sin(9.*a+.8*sin(4.*a));
      diffuseColor.a*=(1.-smoothstep(.01,.22,abs(r-.76+.055*puffs)))*(.69+.31*puffs);
    `,
      );
  };
  g.add(dust);
  let current = null,
    track = null;
  function pose(p) {
    if (current === p) return;
    current = p;
    head.position.copy(p.position);
    head.rotation.y = p.yaw;
    shadow.position.set(p.position.x, 0.055, p.position.z);
    shadow.scale.setScalar(1 - 0.08 * (p.position.y - bite.centerY));
    // maybePalaceCTRLRelated: orient each link between its two
    // simulated anchors. Alternate the roll by a quarter turn.
    for (let i = 0; i < 7; i++) {
      a.fromArray(p.links, i * 3);
      b.fromArray(p.links, (i + 1) * 3);
      pivot.position.lerpVectors(a, b, 0.5);
      b.sub(a);
      // Keep the rings interlocked under tension. The rear socket flips
      // across the head in one tick, so cap the visual stretch there.
      pivot.scale.x = T.MathUtils.clamp((b.length() + 0.42) / 2.53, 1, 1.6);
      pivot.rotation.set(
        i % 2 ? 0 : Math.PI / 2,
        Math.atan2(-b.z, b.x),
        Math.atan2(b.y, Math.hypot(b.x, b.z)),
        'YZX',
      );
      pivot.updateMatrix();
      links.setMatrixAt(i, pivot.matrix);
    }
    links.instanceMatrix.needsUpdate = true;
  }
  function reset() {
    pose(motion.home);
    jaw(0);
    marks.visible = false;
    dust.visible = false;
    track = null;
  }
  function prepare(events, points) {
    track = motion.track(events, points);
    return track ? track.start + track.frames.length - 1 : 0;
  }
  function idle(t, frame) {
    if (frame != null && track && frame >= track.start) return;
    pose(motion.home);
    jaw(frame ?? t * 60);
    marks.visible = false;
    dust.visible = false;
  }
  function play(frame) {
    if (!track || frame < track.start) return;
    const { frames, start } = track;
    const p = frames[Math.min(Math.floor(frame - start), frames.length - 1)];
    pose(p);
    jaw(frame - p.cycle, p);
    marks.visible = !!p.asleep;
    if (marks.visible) marks.material.uniforms.frame.value = frame;
    const age = p.landed ? frame - p.landed.frame : Infinity;
    dust.visible = age < 12;
    if (dust.visible) {
      dust.position.set(p.landed.x, 0.07, p.landed.z);
      dust.scale.setScalar(2.4 + 0.24 * age);
      dust.material.opacity = 0.56 * (1 - age / 12);
    }
  }
  reset();
  return { object: g, reset, prepare, idle, play };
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

// sta_c2.c fn_3_CFD58: six staggered sets of five puffs. Their centres
// stay on a 6 m circle. The ring controller's shrinking radius is a
// translation offset, not a scale for the sand. Batch the 30 billboards
// and derive their ages from the replay frame so seeking is repeatable.
function groundDust() {
  const geo = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1, 1);
  geo.setIndex(quad.index);
  geo.setAttribute('position', quad.attributes.position);
  geo.instanceCount = 30;
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { frame: { value: 0 }, spin: { value: 1 }, opacity: { value: 0 } },
    vertexShader: `
      uniform float frame, spin;
      varying vec2 corner;
      varying float strength, height;
      void main() {
        float i = float(gl_InstanceID);
        float row = floor(i / 5.);
        float angle = radians(mod(i, 5.) * 72. - spin * row * 10.);
        float age = mod(frame + 25. - row * 5., 30.);
        vec3 centre = vec3(6. * cos(angle), .03 * age, 6. * sin(angle));
        vec4 view = modelViewMatrix * vec4(centre, 1.);
        vec2 offset = position.xy * (3. + .1 * age);
        view.xy += offset;
        height = centre.y + dot(offset, viewMatrix[1].xy);
        gl_Position = projectionMatrix * view;
        corner = position.xy * 2.;
        strength = 1. - age / 30.;
      }
    `,
    fragmentShader: `
      uniform float opacity;
      varying vec2 corner;
      varying float strength, height;
      void main() {
        float puff = 1. - smoothstep(.02, 1., dot(corner, corner));
        puff *= smoothstep(0., .45, height);
        gl_FragColor = vec4(1., .69, .27, .41 * opacity * strength * puff);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.forceSinglePass = true;
  // The vertices are expanded in the shader, beyond the unit quad.
  geo.boundingSphere = new T.Sphere(new T.Vector3(), 11);
  const haze = new T.Mesh(geo, mat);
  haze.name = 'palace-ground-dust';
  return haze;
}

// Approximate the overlapping, offset sand layers of props 23/13
// and 23/15 with a continuous envelope up to the weather vane.
function sandColumn() {
  const profile = [
    [5.1, 0],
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
      'varying vec3 dust;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 eye = normalize(-(modelViewMatrix * vec4(position,1.)).xyz);
        dust = vec3(uv.x * 6.2831853, position.y, dot(eye, normalMatrix * normal));`,
      );
    shader.fragmentShader =
      'varying vec3 dust;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float a=dust.x,h=dust.y;
      float sweep=sin(3.*a+1.27*h+.47*sin(a*2.-h*.45));
      float wisps=sin(5.*a+h*4.+sweep*2.);
      float grit=sin(13.*a+h*13.+wisps);
      float fade=(1.-smoothstep(14.,26.39,h))*smoothstep(0.,.52,h);
      fade*=smoothstep(.0,.45,abs(dust.z));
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
    haze = groundDust(),
    shadow = shade(1.84);
  shadow.material.opacity = 0.16;
  g.add(bird, rotor, dust, haze, shadow);
  const rest = rad(x > 0 ? 210 : 150);
  // palaceNadoLogic advances the bob by .03 radians a frame. The
  // moving ball and the vane share the same direction during a hold.
  function idle(t, frame) {
    const f = frame ?? t * 60;
    bird.position.y = rotor.position.y = y + spec.bob * Math.sin((f % 210) * 0.03);
    rotor.rotation.y = f * 0.22;
    bird.rotation.y = rest;
    dust.visible = haze.visible = false;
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
      dust.visible = haze.visible = coast < 150;
      dust.material.opacity = 1 - coast / 150;
      haze.material.uniforms.opacity.value = dust.material.opacity;
      haze.material.uniforms.frame.value = elapsed;
      haze.material.uniforms.spin.value = cap.spin || 1;
      dust.rotation.y = angle;
      bird.rotation.y = rest + angle;
    }
  }
  idle(0, 0);
  return { object: g, idle, play };
}

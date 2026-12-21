// Centre-field monument, in field metres. The field data includes the
// front of the casting but only the parts a ball can reach. Close it on
// the island side and wrap the striped dome all the way around.
import * as T from 'three';
import { batch } from './batch.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const axis = 139.958,
  gold = '#dc9b38',
  alabaster = '#fce7bc';

export function palaceBust(triangles, shadows) {
  const cast = batch(true);
  function put(geo, color, x = 0, y = 0, z = 0, dome = false) {
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2).fill(dome ? 1 : 0), 2));
    cast.put(geo, color, x, y, z);
  }
  function surface(points, indices, color, dome = false) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    if (indices) geo.setIndex(indices);
    put(toCreasedNormals(geo, Math.PI * 0.62), color, 0, 0, 0, dome);
  }
  const face = [],
    smile = [],
    whiskers = [];
  const normal = new T.Vector3(),
    edge = new T.Vector3();
  for (const tri of triangles) {
    const heights = tri.map((p) => p[1]);
    const lo = Math.min(...heights),
      hi = Math.max(...heights);
    if (hi > 47.9 && lo > 42) continue;
    // The collision nose stops above the tip, at the edge of the grin.
    if (tri.some(([, y, z]) => y > 31 && z < 123.98) && lo >= 32) continue;
    const teeth = lo > 26 && lo < 29 && hi > 32.7 && hi < 35.5;
    const whisker =
      lo > 31 &&
      hi < 38.8 &&
      tri.every(([x, y, z]) => Math.abs(x) > 2.5 && z >= 123.98 && z < 134.4) &&
      !tri.some(([, y]) => (y > 36.55 && y < 37.08) || (y > 37.14 && y < 38.5));
    const bucket = teeth ? smile : whisker ? whiskers : face;
    const [a, b, c] = tri.map((p) => new T.Vector3(...p));
    normal.subVectors(b, a).cross(edge.subVectors(c, a));
    if (normal.lengthSq() < 1e-7) continue;
    const center = a.clone().add(b).add(c).divideScalar(3);
    const outward = center.sub(new T.Vector3(0, 35, axis));
    if (bucket !== face) outward.set(0, 0, -1);
    if (normal.dot(outward) < 0) bucket.push(...tri[2], ...tri[1], ...tri[0]);
    else bucket.push(...tri[0], ...tri[1], ...tri[2]);
  }
  surface(face, null, gold);
  surface(smile, null, alabaster);
  surface(whiskers, null, '#b9a27e');

  function oval(x, y, z, w, h, d, color) {
    put(new T.SphereGeometry(1, 12, 8).scale(w, h, d), color, x, y, z);
  }
  // Fill the open back, the recess behind the moustache and the tip
  // of the nose. The latter terminates just above the grin.
  oval(0, 37.8, 140, 13.14, 12.61, 11.87, gold);
  oval(0, 33.1, 136.8, 12.83, 8.3, 10.74, '#9f672b');
  oval(0, 35.37, 124.91, 4.05, 5.11, 5.09, '#d49943');
  for (const s of [-1, 1]) {
    oval(s * 9.11, 32.83, 134.9, 3.36, 4.78, 4.43, '#af742e');

    // The brows are narrow stone ridges. Leave the face gold around the two gems.
    const brow = [
      [1.29, 40.39],
      [1.63, 41.53],
      [5.25, 45.18],
      [9.47, 45.86],
      [10.72, 43.16],
      [9.02, 42.61],
      [7.82, 43.71],
      [5.53, 43.23],
      [2.26, 40.32],
    ];
    const shape = new T.Shape(brow.map(([x, y]) => new T.Vector2(s * x, y)));
    const geo = new T.ExtrudeGeometry(shape, {
      depth: 2.86,
      bevelThickness: 0.12,
      bevelSize: 0.11,
      bevelSegments: 1,
    });
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 125.22 + 0.044 * p.getX(i) ** 2);
    geo.computeVertexNormals();
    put(geo, '#a08b72');
    put(new T.IcosahedronGeometry(0.81, 0), '#48d6a1', s * 3.82, 40.15, 126.36);
  }

  // Twelve facets, slightly raised above the forehead. The stripe heights
  // follow the same angle as the bottom edge of the headdress.
  const points = [],
    indices = [];
  for (const [h, r, lift] of [
    [40.18, 11.6, 5.24],
    [47.99, 17.26, 1.46],
    [53.73, 16.89, 0],
    [58.26, 12.66, 0],
    [65.05, 0, 0],
  ]) {
    const start = points.length / 3;
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6,
        forward = Math.cos(t);
      points.push(r * Math.sin(t), h + lift * Math.max(0, forward), axis - (r + 0.36) * forward);
      if (!start) continue;
      const a = start + i,
        b = start + ((i + 1) % 12);
      indices.push(a - 12, a, b - 12, b - 12, a, b);
    }
  }
  surface(points, indices, '#f4c344', true);
  put(new T.CylinderGeometry(0.48, 0.6, 2.4, 8), gold, 0, 65.83, axis);
  put(new T.OctahedronGeometry(1.02), '#ffde7b', 0, 67.37, axis);
  put(new T.ConeGeometry(0.4, 4.91, 8), gold, 0, 69.8, axis);

  const mesh = cast.finish('palace-bust', shadows);
  mesh.material.onBeforeCompile = gilding;
  return mesh;
}

// The painted bands, crest and warm sky reflection share the casting's
// single draw. The local game maps are used only by the reference viewer.
function gilding(shader) {
  shader.vertexShader =
    'varying vec4 casting;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n casting=vec4(position,uv.x);',
    );
  shader.fragmentShader =
    'varying vec4 casting;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec3 pos=casting.xyz;
    float x=abs(pos.x), y=pos.y, z=139.958-pos.z;
    float aa=max(.05,.52*fwidth(y));
    float front=max(0.,z)/max(.01,length(vec2(x,z)));
    float h=y-front*clamp((55.-y)*.37,0.,5.24);
    float rings=min(abs(h-47.52),min(abs(h-54.27),abs(h-59.62)));
    float edge=min(abs(rings-.85)-.6,min(abs(h-42.02)-.58,abs(y-62.48)-.32));
    vec3 cap=mix(vec3(1.,.62,.053),vec3(1.,.91,.61),1.-smoothstep(-aa,aa,edge));
    // White arched inset with a three-point lapis inlay on the front.
    float patchEdge=max(x-6.98, length(vec2(x,(y-45.8)*1.03))-7.62);
    float badge=(1.-smoothstep(-aa,aa,patchEdge))*step(0.,z);
    cap=mix(cap,vec3(.98,.91,.8),badge);
    float line=abs(y-(48.97+1.23*abs(x-3.16)))-1.97;
    line=max(line,y-51.82+(x-6.06)*.76);
    line=max(line,x-8.13);
    cap=mix(cap,vec3(.055,.17,.64),step(0.,z)*(1.-smoothstep(-aa,aa,line)));
    // Soft occlusion beneath the visor, along the sockets and under the moustache.
    float sockets=length((vec2(x,y)-vec2(4.95,40.58))/vec2(3.74,3.14));
    float recess=1.-smoothstep(.62,1.16,sockets);
    float visor=1.-smoothstep(1.,4.6,abs(y-45.5));
    float smileLine=1.-smoothstep(.08,.42,abs(y-29.83-.041*x*x));
    float edgeLight=1.-smoothstep(.08,.34,abs(sockets-.89));
    float occlusion=(.31*recess+.43*visor+.76*smileLine*step(x,9.)-.16*edgeLight)*smoothstep(5.,11.,z);
    float dim=mix(1.-occlusion, .66+.34*smoothstep(46.,52.,y),casting.w);
    diffuseColor.rgb=mix(diffuseColor.rgb,cap,casting.w)*dim;
  `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
    vec3 view=normalize(vViewPosition);
    vec3 r=inverseTransformDirection(reflect(-view,normal),viewMatrix);
    float light=max(0.,dot(r,normalize(vec3(-.63,.46,-.62))));
    float rim=pow(1.-clamp(dot(view,normal),0.,1.),3.);
    float sheen=smoothstep(-.28,.38,r.y);
    float polish=1.-.75*casting.w;
    float bounce=smoothstep(.21,.5,abs(r.x))*(1.-smoothstep(.62,.99,abs(r.x)));
    float shade=smoothstep(-.76,.85,normal.x);
    outgoingLight*=1.+polish*(.44*sheen+.21*bounce-.21-.12*shade);
    outgoingLight*=mix(1.,.73+.41*shade,casting.w);
    outgoingLight+=polish*vec3(.084,.049,.009)*bounce;
    outgoingLight+=polish*vec3(1.,.81,.49)*(.32*pow(light,8.)+.46*pow(light,43.)+.21*rim);
    #include <opaque_fragment>
  `,
      );
}

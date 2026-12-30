// Championship lighting uses the existing surface pass. Keep the light in
// field space even on carvings whose texture coordinates move with the mesh.
import * as T from 'three';

const varyings = 'varying vec3 keepPosition, keepNormal;\n';
const lighting = `
float falloff(vec3 v) { return exp2(-1.65*dot(v,v)); }
vec3 championshipLight(vec3 lit, vec3 pigment, float t) {
  vec3 p = vec3(abs(keepPosition.x),keepPosition.yz);
  vec3 n = normalize(keepNormal);
  // Centre and side grates, then the two long diagonal openings by the gates.
  vec2 gate = p.xz-vec2(41.,15.);
  vec2 along = vec2(.61,.79);
  float heat = falloff((p-vec3(0.,0.,77.))/vec3(21.,11.,10.))
             + falloff((p-vec3(41.,0.,56.))/vec3(10.,11.,17.))
             + falloff(vec3(dot(gate,along)/20.,p.y/10.,dot(gate,vec2(-along.y,along.x))/8.));
  heat *= 1.+.058*sin(2.7*t+p.z*.42)+.037*sin(4.6*t+p.x*.64);
  vec3 fire = vec3(1.,.165,.016);
  // The reliefs have baked lighting. Pick out the cut edges in moonlight
  // and catch the underside of the jaw and fists in the firelight.
  #ifdef RIO_RELIEF
    float moon = max(0.,dot(n,vec3(-.77,.62,-.11)));
    float bounce = max(0.,dot(n,vec3(.4,-.87,-.3)));
    float edge = 1.-abs(dot(n,normalize(cameraPosition-keepPosition)));
    vec3 tint = vec3(.24,.31,.62) + vec3(.98,1.36,2.16)*moon;
    tint += fire*(3.1*bounce+1.85*heat);
    // The stone deep in the eye sockets catches the furnace light.
    vec3 socket = p-vec3(1.55,19.58,91.1);
    socket.y -= .42*socket.x;
    socket.z -= .72*socket.x;
    float reflection = falloff(socket/vec3(1.24,.6,.56));
    return lit*tint + sqrt(lit)*edge*edge*edge*mix(fire,vec3(.28,.51,1.),moon)*1.14
           + vec3(2.5,.48,.032)*reflection;
  #endif
  // A wide pool of cold light over the diamond, with warmer light at home.
  float field = falloff((p-vec3(0.,0.,21.))/vec3(24.,16.,24.));
  float plate = falloff((p-vec3(0.,0.,-1.))/vec3(10.,9.,9.));
  float sea = smoothstep(49.,71.,length(p.xz-vec2(0.,28.8)))*exp2(-.14*max(p.y,0.));
  vec3 fill = vec3(.54,.71,1.)*field + vec3(1.,.58,.26)*plate;
  // Concentrate the brightest bounce in the pits and along their lips.
  float below = smoothstep(.45,3.95,-p.y);
  fill += fire*(heat*(2.7-1.25*n.y+5.*below)+sea*(.76-.56*n.y));
  fill += vec3(2.8,.78,.13)*heat*heat*heat;
  // Cool highlights along the battlements above the red light.
  fill += vec3(.08,.16,.36)*smoothstep(5.,19.,p.y)*(.7+.3*n.y);
  return lit + pigment*fill;
}
`;

export function championshipShader(shader, kind) {
  shader.fragmentShader = '#define RIO_CHAMPIONSHIP\n' + shader.fragmentShader;
  if (kind === 'lava' || kind === 'crags' || kind === 'ashSky') return;
  shader.vertexShader =
    varyings +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
     keepPosition = (modelMatrix * vec4(position,1.)).xyz;
     keepNormal = mat3(modelMatrix) * normal;`,
    );
  const relief = kind === 'carving' ? '#define RIO_RELIEF\n' : '';
  shader.fragmentShader =
    relief +
    varyings +
    lighting +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight = championshipLight(outgoingLight, diffuseColor.rgb, rioTime);
       #include <opaque_fragment>`,
    );
}

// A single batch of camera-facing glows and sparks. Each source follows
// a strip of exposed lava. Fixed phases keep replays and stills repeatable.
export function castleGlow(time) {
  const sources = [];
  let seed = 431;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function vent(x, z, span) {
    sources.push(x, z, span, -1);
    for (let i = 0; i < 9; i++) {
      sources.push(x + (random() - 0.5) * 7, z + (random() - 0.5) * 6, 0.092 + 0.16 * random(), random());
    }
  }
  for (const x of [-10, 0, 10]) vent(x, 77, 24);
  for (const side of [-1, 1]) {
    for (const z of [49, 56, 63]) vent(side * 41, z, 19);
    for (const d of [-6, 0, 6]) vent(side * (41 + d), 15 + d * 1.29, 18);
  }
  const plane = new T.PlaneGeometry();
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('source', new T.InstancedBufferAttribute(new Float32Array(sources), 4));
  geometry.instanceCount = sources.length / 4;
  // Billboards expand in view space, even when the host mirrors the field.
  const material = new T.ShaderMaterial({
    uniforms: { time },
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      attribute vec4 source;
      uniform float time;
      varying vec2 uvGlow;
      varying vec4 tint;
      void main() {
        float phase = source.w;
        vec2 size = vec2(source.z);
        vec3 p = vec3(source.x,.35,source.y);
        if (phase < 0.) {
          tint = vec4(1.,.29,.036,.26+.022*sin(time*2.7+p.z*.42));
        } else {
          float age = fract(phase+time*(.14+source.z));
          p.y += age*(5.+phase*6.);
          p.x += sin(phase*65.+age*5.)*.55;
          size.y *= 2.4;
          tint = vec4(1.,.73-.46*age,.18,4.*age*(1.-age));
        }
        vec4 center = modelViewMatrix*vec4(p,1.);
        tint.a *= 1.-smoothstep(160.,290.,-center.z);
        center.xy += position.xy*size;
        gl_Position = projectionMatrix*center;
        uvGlow = 2.*position.xy;
      }`,
    fragmentShader: `
      varying vec2 uvGlow;
      varying vec4 tint;
      void main() {
        float r = max(0.,1.-dot(uvGlow,uvGlow));
        gl_FragColor = vec4(tint.rgb,tint.a*r*r*r);
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'championship-glow';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

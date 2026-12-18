// Materials in field metres. The same shader shades the collision floor and
// the vector inlays. One small repeatable noise tile supplies all seven parks.
import * as THREE from 'three';

function noiseTile() {
  let seed = 73;
  const bytes = new Uint8Array(256 * 256);
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  const tile = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps = tile.needsUpdate = true;
  return tile;
}

const kinds = [
  'plain',
  'grass',
  'clay',
  'stone',
  'seats',
  'upper',
  'river',
  'sand',
  'wood',
  'enamel',
  'padding',
  'brick',
  'jungle',
  'sea',
  'lava',
  'meadow',
  'board',
  'coast',
  'lawn',
  'islandClay',
  'roundel',
  'islandTurf',
];

export function fieldSurface(park, style) {
  const { r, g, b } = new THREE.Color(style);
  if (g > r && g > b) {
    if (park === 'garden' || park === 'palace') return 'lawn';
    if (park === 'jungle') return 'jungle';
    if (park === 'meadow') return 'meadow';
    return park === 'island' ? 'islandTurf' : 'grass';
  }
  if (park === 'island') return b > 0.65 ? 'plain' : 'islandClay';
  if (park === 'castle') return 'stone';
  if (park === 'palace') return 'sand';
  if (park === 'toy') return 'enamel';
  return 'clay';
}

export function structure(park, key, slope, height, color) {
  if (key === 'water') return 'river';
  if (key === 'foulLine') return 'plain';
  if (park === 'island') {
    if (key === 'wall' || key === 'back') return 'padding';
    // Only the raked tiers, never the vertical fascias or flat walkways.
    if (slope > 0.62 && slope < 0.97 && height > 2.5 && color.b >= color.r * 0.92)
      return height > 13 ? 'upper' : 'seats';
  }
  if (park === 'castle' || park === 'palace') return 'brick';
  if (park === 'garden' && height > 1 && color.r < 1.6 * color.g) return 'brick';
  if (park === 'jungle' && color.r > color.b * 1.35) return 'wood';
  if (park === 'meadow' && key === 'wall') return 'wood';
  return park === 'toy' ? 'enamel' : 'plain';
}

const patterns = `
uniform sampler2D rioNoise;
uniform float rioTime;
uniform bool rioNight;
varying vec3 rioP;
varying vec2 rioPanel;
varying float rioKind;

float grain(vec2 p) { return texture2D(rioNoise, p / 256.).r - .5; }
// Antialias the repeats at long range and grazing angles.
float seam(float u, float width) {
  float a = min(.49, .6 * fwidth(u)) + .001;
  return (1. - smoothstep(width - a, width + a, abs(fract(u + .5) - .5)))
    * (1. - smoothstep(.2, .49, a));
}
vec3 finishSurface(vec3 c) {
  vec2 p = rioP.xz;
  float t = rioTime;
  int kind = int(rioKind + .5);
  if (kind == 0) return c;
  if (kind == 16) {
    // The three recessed score windows on the existing centre-field board.
    vec2 uv = (rioP.xy - vec2(9.08,10.2)) / vec2(14.4,8.4);
    vec2 block = abs(vec2(fract(uv.x*3.+.5)-.5, abs(uv.y)-.226));
    float inset = step(block.x,.39)*step(block.y,.15);
    float rim = step(block.x,.41)*step(block.y,.163);
    return mix(mix(vec3(.76,.088,.066), vec3(1.,.65,.38),rim),vec3(.026,.036,.07),inset);
  }
  if (kind == 20) {
    vec2 uv = (rioP.xy - vec2(9.08,17.04)) / vec2(2.62,2.27);
    return mix(vec3(1.,.98,.87),vec3(.96,.065,.035),smoothstep(.68,.74,length(uv)));
  }
  if (kind == 1) {
    float d = length((p - vec2(0.,40.)) / vec2(79.,78.));
    float light = 1.18 - .43*d*d + .042*cos(p.y*.118);
    return c * vec3(light*light,light,.94);
  }
  if (kind == 21 || kind == 19) {
    // Broad pools of light keep the turf smooth at replay scale.
    float d = length((p - vec2(0.,40.)) / vec2(79.,78.));
    float light = 1.18 - .43*d*d + .042*cos(p.y*.118);
    if (rioNight) {
      float falloff = smoothstep(.24,.94,d);
      light = 1.26 - .97*falloff;
      c *= mix(vec3(.94,1.,.96),vec3(.78,.86,1.32),falloff);
    }
    // Restrained, mip-filtered flecks and alternating single-direction cuts.
    if (kind == 19) {
      float clay = .085*grain(p*2.6) + .045*grain(p*9.) + .05*grain(p*.42);
      return c * (.52 + .47*light + clay);
    }
    float pass = p.x / 13.;
    float stripe = smoothstep(-.16,.16,cos(pass*6.28318))-.5;
    float mow = stripe * (1. - smoothstep(.15,.5,fwidth(pass)));
    float nap = .09*grain(p*vec2(8.,3.)) + .042*grain(p*.76);
    return c * vec3(light*light,light,.94) * (1. + .128*mow + nap);
  }
  if (kind == 17) {
    // The sand wraps around the entire site. An irregular oval keeps the
    // centre-field beach in place and closes the shore behind home plate.
    float day = rioNight ? 0. : 1.;
    vec2 q = (p-vec2(0.,23.))*vec2(.816,1.);
    float r = length(q);
    vec3 ray = normalize(cameraPosition-rioP);
    vec3 sea = mix(vec3(.0065,.0212,.0578),vec3(.0382,.2918,.6038),day);
    vec3 horizon = mix(vec3(.0222,.0648,.1878),vec3(.15,.521,.745),day);
    vec3 farWater = mix(horizon,sea,clamp(ray.y/.047,0.,1.));
    if (r>365.) return farWater;
    float coast = r-137. + 4.*sin(p.x*.049)*cos(p.y*.038) + 1.6*sin(.087*p.x+.062*p.y);
    float swell = .65*sin(.16*p.x+.12*p.y+t*.66) + .5*sin(.27*p.x-.18*p.y-t*.83);
    float line = coast + swell;
    vec3 sand = mix(vec3(.08,.1,.19),vec3(1.,.797,.45),day);
    vec3 shallows = mix(vec3(.02,.105,.18),vec3(.13,.89,.76),day);
    vec3 deep = mix(vec3(.006,.019,.075),vec3(.022,.29,.62),day);
    float tide = grain(p*.048) + .28*grain(p*.18);
    vec3 water = mix(shallows,deep,smoothstep(-5.,69.,coast + tide*17.));
    float roll = .5+.5*cos(.65*line + 1.2*swell + t*.95);
    water += (.02+.064*day)*roll*smoothstep(1.,9.,coast)*(1.-smoothstep(10.,50.,coast));
    water *= 1. + .12*tide + .1*grain(p*vec2(.12,.92));
    sand *= 1.-.16*smoothstep(-5.,-.2,line) + .05*grain(p*.55);
    // Rounded lawn and concourse under the stands, fading into the cove.
    float apron = length((p - vec2(0.,25.))*vec2(.94,1.)) + 2.6*tide;
    float lawn = 1. - smoothstep(119.,121.,apron+4.*sin(p.x*.08)*cos(p.y*.09));
    lawn *= 1.-smoothstep(88.,117.,p.y);
    vec3 turf = mix(vec3(.029,.079,.072),vec3(.29,.64,.127),day);
    sand = mix(sand,turf*(1.+.17*tide),lawn);
    float path = 1.-smoothstep(3.6,4.,abs(apron-105.));
    vec3 paving = mix(vec3(.08,.13,.2),vec3(.94,.81,.57),day);
    sand = mix(sand,paving,path*lawn);
    sand *= .79 + .21*smoothstep(89.,103.,apron);
    vec3 beach = mix(sand,water,smoothstep(-.8,1.3,line));
    float foam = 1.-smoothstep(.35,1.5,abs(line));
    foam += .54*(1.-smoothstep(.16,.82,abs(line-5.+swell)))*roll;
    beach = mix(beach, mix(vec3(.22,.48,.7),vec3(.96,1.,.95),day),foam*.85);
    // Match the lower sky at the far edge from any elevation.
    return mix(beach,farWater,smoothstep(210.,365.,r));
  }
  if (kind == 13 || kind == 6 || kind == 14) {
    // Flow, highlights and molten crust without a reflection render target.
    vec2 q = p * vec2(.33,.65) + t * vec2(.55,.14);
    float ripple = grain(q) + .46 * grain(q * 2.7 - t * .65);
    if (kind == 14) {
      float flow = grain(.24*q + ripple*.18) + ripple*.32;
      vec3 hot = mix(vec3(.32,.016,.003),vec3(1.0,.14,.004),smoothstep(-.5,.12,flow));
      return mix(hot,vec3(1.6,.74,.075),smoothstep(.19,.52,flow));
    }
    float wave = sin(p.y * 1.5 + ripple * 3. + t);
    float foam = smoothstep(.38,.64,ripple + .18*wave);
    return c * (1. + ripple * .48 + .09 * wave) + vec3(.4,.75,.84) * foam * (kind == 6 ? .6 : .27);
  }
  if (kind == 4 || kind == 5) {
    float row = rioP.y / 1.12;
    float aisle = seam(rioPanel.x / 15., .038);
    vec3 seats = kind == 4 ? vec3(.065,.245,.62) : vec3(.28,.49,.75);
    seats *= 1. - .28*seam(row,.14) + .12*seam(row+.26,.12);
    float back = 1.-.13*seam(rioPanel.x/.92 + .5*floor(row),.04);
    vec3 stands = mix(seats*back,vec3(.73,.82,.86),aisle);
    return stands * (rioNight ? vec3(.44,.49,.64) : vec3(1.));
  }
  if (kind == 10) {
    return vec3(.035,.13,.46) * (1. - .12*seam(rioPanel.x/3.,.025) + .2*seam(rioP.y/4.,.03));
  }
  if (kind == 11 || kind == 3) {
    vec2 v = kind == 3 ? vec2(p.x+p.y,p.y-p.x)*.27 : rioPanel/vec2(3.2,1.55);
    if (kind == 11) v.x += .5*mod(floor(v.y),2.);
    float edge = max(seam(v.x,.02),seam(v.y,.024));
    float block = grain(floor(v) + .5);
    c *= 1. + .14*block + .12*grain(v*5.) - .35*edge + .1*seam(v.y-.045,.02);
    return c;
  }
  if (kind == 8) {
    return c * (1.18 + .32*grain(rioPanel * vec2(.45,7.)) - .52*seam(rioPanel.y/1.3,.035));
  }
  if (kind == 9) {
    return c * (.94 + .18*cos(p.x*.09) + .12*cos(p.y*.19)) + vec3(.012,.02,.06);
  }
  float detail = .18*grain(p*3.5) + .28*grain(p*17.) + .075*grain(p*.65);
  if (kind == 12) {
    c *= 1.4 + detail*1.7 + .39*grain(p*.18);
  } else if (kind == 18) {
    c *= 1. + detail;
  } else if (kind == 15) {
    c *= 1. + detail + .1*grain(p*.18);
    // Small scattered flower heads in the outfield turf.
    vec2 cell = floor(p/6.);
    float seed = grain(cell+.5);
    vec2 center = cell*6.+3.+vec2(seed,grain(13.+cell+.5))*4.;
    float radius = length(p-center);
    if (seed > .04 && p.y > 12. && radius < .48) {
      vec3 petal = seed > .28 ? vec3(1.,.39,.5) : vec3(1.,.93,.68);
      c = mix(c,petal,1.-smoothstep(.23,.46,radius));
    }
  } else if (kind == 7) {
    c *= 1. + detail*.64 + .032*sin(p.y*3.+sin(p.x*.5));
  } else {
    c *= 1. + detail*1.3;
  }
  return c;
}
`;

export function createSurfaces(islandNight = false) {
  const time = { value: 0 };
  const tile = noiseTile();
  function shade(material, kind) {
    // A constant attribute for a vector layer, per-triangle data for the bowl.
    const mode = kind ? kinds.indexOf(kind) : -1;
    material.customProgramCacheKey = () => 'rio-surface-' + mode;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.rioNoise = { value: tile };
      shader.uniforms.rioTime = time;
      shader.uniforms.rioNight = { value: islandNight };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `
        #include <common>
        varying vec3 rioP;
        varying vec2 rioPanel;
        varying float rioKind;
        ${mode < 0 ? 'attribute float finish;' : ''}
      `,
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        rioP = (modelMatrix * vec4(position,1.)).xyz;
        rioKind = ${mode < 0 ? 'finish' : mode.toFixed(1)};
        rioPanel = ${mode < 0 ? 'uv' : 'rioP.xz'};
      `,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + patterns)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb = finishSurface(diffuseColor.rgb);',
        );
    };
  }
  return {
    shade,
    id: (kind) => kinds.indexOf(kind),
    update(ms) {
      time.value = ms / 1000;
    },
    dispose() {
      tile.dispose();
    },
  };
}

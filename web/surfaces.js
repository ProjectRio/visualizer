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
  'paper',
  'cardboard',
  'descending',
  'ascending',
  'horizontal',
  'vertical',
  'coping',
  'shingles',
  'boxwood',
  'gardenWall',
  'limestone',
  'pool',
  'platform',
  'bank',
  'soil',
  'wetSoil',
  'cascade',
  'basalt',
  'staves',
  'lumber',
  'rimWood',
  'shelf',
  'baseWood',
  'millstone',
  'pen',
  'parapet',
  'palaceStone',
  'sandFan',
  'stucco',
];

export function fieldSurface(park, style, id) {
  if (park === 'palace' && id === 'infield') return 'sandFan';
  if (park === 'palace' && id) return 'plain';
  if (park === 'jungle') {
    if (['pads', 'mound', 'plate'].includes(id)) return 'platform';
    if (id === 'rings' || id === 'inset') return 'platform';
    if (id === 'bark') return 'rimWood';
    if (id === 'earth') return 'soil';
    if (id === 'banks') return 'wetSoil';
    if (id) return 'plain';
  }
  if (park === 'garden') {
    if (['descending', 'ascending', 'horizontal', 'vertical', 'coping'].includes(id)) return id;
    if (id === 'terraces') return 'stone';
    if (id === 'chalk' || id === 'basin') return 'plain';
  }
  const { r, g, b } = new THREE.Color(style);
  if (g > r && g > b) {
    if (park === 'garden' || park === 'palace') return 'lawn';
    if (park === 'jungle') return 'jungle';
    if (park === 'meadow') return 'meadow';
    return park === 'island' ? 'islandTurf' : 'grass';
  }
  if (park === 'island' || park === 'meadow') return b > 0.65 ? 'plain' : 'islandClay';
  if (park === 'garden') return 'islandClay';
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

// Only Peach Garden compiles these finishes. The paving axes correspond
// to Group02's four stone textures. Keep each joint across the path.
const gardenPatterns = `
  if (kind == 18 || kind == 19 || kind == 3 || (kind>=24 && kind<=28)) {
    // Soft shade at the foot of the gate and beside the boundary.
    if (kind == 19) c *= .97+.22*grain(p*28.);
    float wing = 1.-smoothstep(31.,42.,abs(p.x+.16*(90.-p.y)));
    float shade = wing*smoothstep(63.,78.,p.y) + .34*smoothstep(49.,60.,abs(p.x));
    c *= mix(vec3(1.),vec3(.55,.66,.82),min(1.,shade));
  }
  if (kind >= 24 && kind <= 27) {
    float along = rioPanel.x/1.54;
    float edge = abs(rioPanel.y);
    float joint = seam(along,.032);
    float bevel = seam(along-.061,.035);
    // The two five-sided corner stones at home meet a straight and
    // a diagonal path. Bevel the exposed sides, grout the two joins.
    if (kind == 26 && p.y < 10.) {
      vec2 v = vec2(abs(p.x),p.y);
      float side = min(v.x-2.031, (v.y-v.x-3.47)*.707107);
      edge = .8-min(side,dot(v,vec2(.38268,.92388))-7.953);
      float join = min(9.361-v.y,(12.994-v.x-v.y)*.707107);
      joint = 1.-smoothstep(.015,.075,join);
      bevel = smoothstep(.05,.115,join)*(1.-smoothstep(.12,.18,join));
    }
    float rim = smoothstep(.55,.73,edge);
    float pores = .16*grain(p*5.)+.15*grain(p*14.);
    float slab = grain(vec2(floor(along),float(kind)));
    vec3 stone = c*(.96+.092*slab+pores+.22*bevel-.62*joint);
    vec3 side = mix(vec3(.14,.08,.05),vec3(.27,.34,.12),.52+grain(p*2.));
    return mix(stone,side,rim*.90)*(1.+.18*seam(edge-.52,.038));
  }
  if (kind == 28 || kind == 32) {
    vec2 v = vec2(abs(p.x),p.y);
    vec2 center = v.x>18. ? vec2(30.4,-7.9) : vec2(0.,v.y<10. ? 0. : v.y<35. ? 17.835 : v.y<76. ? 60. : 90.);
    float radius = v.x>18. ? 8.98 : v.y<10. ? 7.88 : v.y<35. ? 4.77 : v.y<76. ? 13.58 : 11.36;
    float arc = atan(v.y-center.y,v.x-center.x);
    float r = length(v-center);
    float u = arc*floor(radius*1.6)/3.14159;
    float d = abs(r-radius);
    if (kind==32) {
      u = arc*10./3.14159+.5;
      d = abs(r*cos((fract(u)-.5)*.314159)-8.25);
    }
    float lip = smoothstep(.29,.57,d);
    float joint = seam(u,.019);
    float ridge = .25*seam(d-.282,.06)-.23*seam(d-.185,.053);
    return c*(.96-.46*lip+ridge-.38*joint+.12*grain(v*4.)+.10*grain(v*12.));
  }
  if (kind == 29) {
    vec2 uv = vec2(rioPanel.x/1.96,rioP.y/.72);
    float tile = seam(uv.x+.5*mod(floor(uv.y),2.),.022);
    return c*(1.+.16*grain(floor(uv))-.19*tile-.26*seam(uv.y,.06)+.14*seam(uv.y-.14,.04));
  }
  if (kind == 30) {
    // Broad washes of colour follow the clipped faces. Fade the painted
    // leaves away before they become dots in the full-field view.
    vec2 uv = rioPanel;
    float sun = smoothstep(.02,1.55,rioP.y);
    vec3 green = c * mix(vec3(.64,.79,.92),vec3(1.48,1.31,.98),sun)
                   * (1.+.32*grain(uv*1.48));
    vec2 tile = uv*vec2(1.4,1.92);
    float width = max(fwidth(tile.x),fwidth(tile.y));
    float detail = 1.-smoothstep(.07,.30,width);
    tile.x += .5*mod(floor(tile.y),2.);
    vec2 cell = floor(tile);
    float pick = grain(cell+.5);
    vec2 q = fract(tile)-.5-vec2(.42*grain(cell+9.5),.42*grain(cell+17.5));
    vec2 leaf = vec2(abs(q.x)-.14, q.y);
    leaf.y -= .87*leaf.x;
    float d = length(leaf*vec2(1.28,1.));
    float shape = 1.-smoothstep(.11-width,.17+width,d);
    green *= 1.+shape*(.18+.46*pick)*detail;
    // Occasional small, four-petal blossoms above a pair of leaves.
    vec2 petal = abs(q-vec2(0.,.105));
    float r = length(petal-vec2(.054,.074));
    float bloom = step(.421,pick)*(1.-smoothstep(.062-width,.098+width,r));
    return mix(green,vec3(1.,.42,.46),bloom*detail);
  }
  if (kind == 31) {
    float y = rioP.y;
    vec2 uv = rioPanel/vec2(1.92,.81);
    float brick = max(seam(uv.y,.043),seam(uv.x+.5*mod(floor(uv.y),2.),.025));
    float post = seam(rioPanel.x/8.,.094);
    float border = max(step(y,1.),step(5.98,y));
    vec3 wall = mix(c,vec3(.86,.83,.76),max(post,border));
    return wall*(1.-.33*brick+.14*grain(floor(uv))+.11*seam(uv.y-.12,.054));
  }
  if (kind == 33) {
    vec2 q = p-vec2(0.,60.);
    float r=length(q);
    // The game scrolls a noise field through the water every third frame.
    vec2 drift = vec2(.0, floor(20.*t));
    float warp = grain(q*4.-drift);
    float glint = grain(q*6.+vec2(1.7*warp,.35*t));
    float wake = sin(r*6.-t*3.+warp*2.)*(1.-smoothstep(.16,.62,fwidth(r)));
    float deep = smoothstep(.6,5.,r);
    vec3 water = mix(vec3(.009,.078,.115),c,deep);
    water *= 1.+.092*wake+.22*warp+.32*glint;
    // Small pool of disturbed water at the foot of the nozzle.
    water += vec3(.026,.068,.091)*(1.-smoothstep(1.,1.28,r+.14*warp));
    water += vec3(.055,.21,.24)*smoothstep(.32,.57,glint+.23*warp);
    return mix(water,vec3(.036,.225,.318),smoothstep(6.92,7.42,r));
  }
`;

const junglePatterns = `
  if (kind == 45) {
    vec2 q = rioPanel;
    float r = length(q);
    float joint = abs(q.x+.31*q.y);
    float cut = min(abs(r-5.52),abs(r-7.61));
    float groove = 1.-smoothstep(.06,.28,min(joint,cut));
    float fleck = grain(q*2.5)+.64*grain(q*6.5);
    return c*(.89+.36*fleck+.29*grain(q*.7))*(1.-groove*.58);
  }
  if (kind == 44) {
    float l = grain(p*vec2(16.,1.7));
    return c*(.93+.4*l+.21*grain(p*vec2(5.,.58))-.34*seam(p.x/.29,.036));
  }
  if (kind == 34 || kind == 40 || kind == 41 || kind == 42) {
    // Run the grain along the local boards, including each mitred rim.
    vec2 wood = rioPanel;
    float shade = 1.;
    if (kind == 34) {
      vec2 pad = abs(p.x)>10. ? vec2(abs(p.x)-18.797,p.y-19.445) : p;
      wood = abs(p.x)>10. ? vec2(pad.x-pad.y,pad.x+pad.y)*.707107 : p.y>30. ? p.yx : p;
      float board = wood.x/(p.y<8. ? .62 : p.y<25. && abs(p.x)<10. ? .85 : .68);
      shade += .32*grain(vec2(floor(board)+.5,3.5))-.29*seam(board,.022);
    } else if (kind == 42) {
      bool corner = abs(p.x)>10.;
      bool home = !corner && p.y<8.;
      vec2 center = corner ? vec2(18.797,19.445) : vec2(0.,home?0.:p.y>30.?38.789:17.828);
      vec2 q = vec2(abs(p.x),p.y)-center;
      float sides = home ? 40. : 16.;
      float stepAngle = 6.2831853/sides;
      float angle = atan(q.y,q.x)/stepAngle;
      float r = length(q)*cos((fract(angle)-.5)*stepAngle)/cos(.5*stepAngle);
      float inner = home ? 4.79 : center.y==17.828 ? 4.11 : 3.06;
      float width = home ? .95 : center.y==17.828 ? .65 : .69;
      wood = vec2(r, angle*1.6);
      shade += .25*grain(vec2(floor(angle),1.))-.48*seam(angle,.014)
          -.36*seam((r-inner)/width,.06);
    } else if (kind == 40) {
      if (wood.x < 0.) {
        float sheen = pow(abs(sin(wood.x*6.2831853+.9)),12.);
        return c*(1.24+1.08*sheen+.17*grain(wood*vec2(47.,1.))) + vec3(.064,.074,.074);
      }
      if (wood == vec2(0.)) return c;
      shade -= .77*seam(wood.x,.037);
      wood.x *= 1.8;
    }
    float warp = grain(wood*vec2(1.2,.5));
    wood.x += .105*warp+.04*grain(wood*vec2(4.,.8));
    float fibers = .45*grain(wood*vec2(5.3,.6))+.38*grain(wood*vec2(18.,1.7))
                 +.21*grain(wood*vec2(44.,4.));
    return c*max(.12, shade+fibers+.21*warp);
  }
  // The narrow return at the foot of the dugouts meets the grass.
  if (kind == 43 && rioP.y <= 0. && rioP.y > -.1 && length(p-vec2(0.,10.)) < 44.) kind = 12;
  if (kind == 35 || kind == 43) {
    // Cut banks have ledges, a broken vertical grain and a mossy foot.
    float y = rioP.y;
    vec2 face = vec2(atan(p.x,p.y-42.)*54., y);
    if (kind == 43) face = p;
    float mass = grain(face*vec2(.38,.56));
    float ledge = grain(face*vec2(1.29,4.7)+mass*.68);
    float fleck = grain(face*vec2(2.4,8.)+ledge*.65);
    float light = .94+.85*mass+.64*ledge+.48*fleck+.23*grain(face*11.);
    if (kind == 43) {
      float shade = smoothstep(4.,9.,length(vec2(abs(p.x)-32.54,p.y-100.63)));
      // Mute the grain as the soil blends into the grassy slopes.
      float grass = smoothstep(-.025,.046,c.g-c.r+.014*mass);
      float bank = smoothstep(46.,60.,-p.x-.36*p.y+5.*mass+2.*ledge);
      c = mix(c,vec3(.056,.126,.028),bank*(1.-grass));
      return c*mix(light,.96+.25*mass+.18*ledge,grass)*mix(.38,1.,shade);
    }
    float crack = grain(vec2(face.x*1.58+.57*mass+.43*ledge+.18*fleck+y*.22,y*.47));
    float split = smoothstep(.23,.46,crack+.17*fleck);
    light *= (1.-.63*split)*(.69+.39*smoothstep(.1,2.7,y));
    vec3 rock = mix(c,vec3(.086,.048,.039),smoothstep(3.1,3.78,y+.56*mass));
    float moss = 1.-smoothstep(-.21,1.04,y+.81*mass+.52*fleck);
    return mix(rock,vec3(.11,.143,.072),moss*.84)*max(.15,light);
  }
  if (kind == 12 || kind == 36 || kind == 37) {
    // Ground and inlay use the same colours on the measured boundary.
    // The sign comes from the SVG triangles, including the grass islands.
    vec2 field = vec2(-p.x,p.y);
    vec2 distances = texture2D(soilEdge,(field+vec2(48.,20.))/vec2(96.,128.)).rg;
    float d = (kind == 12 ? -1. : 1.) * distances.r * 2.5;
    float mottle = grain(field*.68);
    float blades = grain(field*3.8);
    float dirt = smoothstep(-1.32,1.32,d + mottle*1.55 + blades*.68);
    // Broad shafts of light fall across third base and the centre-field bank.
    vec2 ray = vec2(field.x-.48*field.y,field.y);
    float pool = smoothstep(-.22,.49,grain(ray*vec2(.083,.045))+.23*grain(field*.19));
    float light = .56+.63*pool+.23*grain(field*.19)+.21*mottle+.17*blades;
    vec3 turf = jungleGrass*vec3(.82,.77,.88)*(.94+.37*grain(field*13.));
    vec3 earth = jungleDirt*(.93+.19*grain(field*1.8)+.2*grain(field*8.));
    // Wet soil gets darker towards the current.
    if (kind == 37) {
      earth = mix(earth,c*.72,smoothstep(.0,.92,d));
      earth = mix(vec3(.019,.043,.035),earth,smoothstep(-.07,.21,distances.g+.09*mottle));
    }
    // Shade under the tree line, with a broken edge over deep outfield.
    float shade = smoothstep(61.,100.,length(field-vec2(0.,9.))+10.*grain(field*.1));
    return mix(turf,earth,dirt)*light*(1.-.34*shade);
  }
  if (kind == 39) {
    vec2 uv = vec2(p.x + .38*p.y, rioP.y-.39*p.y);
    float fold = grain(uv*.29);
    float seamNoise = grain(uv*1.15+fold*1.55);
    float stone = .87+.4*fold+.3*seamNoise+.19*grain(uv*3.4)+.28*grain(vec2(p.x-p.y,rioP.y)*1.5);
    return mix(c,vec3(.26,.35,.44),.19)*stone;
  }
  if (kind == 38) {
    vec2 flow = rioPanel - vec2(0., t*.62);
    float veil = grain(flow*vec2(11.,16.));
    float strands = grain(flow*vec2(35.,19.)+vec2(veil,0.));
    float froth = smoothstep(.0,.39,strands*.84+veil+.11);
    float foam = smoothstep(.82,.98,rioPanel.y+strands*.12);
    return mix(c*vec3(.42,.5,.57),vec3(.94,1.,1.),max(froth,foam));
  }
  if (kind == 6) {
    // Undo the field mirror. The along-stream coordinate increases
    // from the falls through left field and out at the first-base gate.
    vec2 q = vec2(-p.x,p.y-57.);
    float along = dot(q,vec2(.83,-.557));
    float bend = -4.6 + 9.95*smoothstep(-28.,24.,along)
                     - 11.6*smoothstep(22.,57.,along) + 3.7*smoothstep(56.,75.,along)
                     - .94*max(0.,along-82.);
    float across = dot(q,vec2(.557,.83))-bend;
    // The outlet has its own curving centreline past the bridge.
    vec2 uv = mix(vec2(along,across),rioPanel,smoothstep(46.,63.,q.x));
    uv.x -= 2.7*t;
    float eddy = grain(uv*vec2(.44,1.12));
    float wake = grain(uv*vec2(.83,3.6)+vec2(0.,eddy*1.35));
    float stones = grain(q*1.76);
    vec3 current = c*(.71+.42*eddy+.36*wake+.51*stones)+vec3(.046,.098,.094)*smoothstep(.29,.56,wake+.31*eddy);
    vec2 st = (q+vec2(48.,77.))/vec2(96.,128.);
    float edge = texture2D(soilEdge,st).g;
    float depth = smoothstep(-.09,.36,edge+.09*stones+.05*wake);
    depth = max(depth,smoothstep(.47,.5,abs(st.x-.5)));
    // Dappled shade darkens the stream as it passes under the crowns.
    float shade = smoothstep(71.,124.,q.x+16.*grain(p*.31));
    return mix(vec3(.019,.043,.035),current,depth)*(1.-.66*shade);
  }
`;

const palacePatterns = `
  if (kind == 7 || kind == 49) {
    vec2 q = abs(p - vec2(0.,17.85));
    float r = length(q);
    float sand = grain(p*.61)*.11 + grain(p*4.)*.16 + grain(p*21.)*.17;
    if (r < 4.05) {
      float ring = smoothstep(3.77,3.97,r) + .67*(1.-smoothstep(.035,.093,abs(r-3.49)));
      return vec3(.234,.164,.213)*(1.07 + sand - .44*ring - .21*r/4.);
    }
    if (kind == 49) {
      float edge = texture2D(soilEdge,(vec2(-p.x,p.y)+vec2(48.,20.))/vec2(96.,128.)).r;
      c = mix(outerSand,c,smoothstep(.0,.48,edge+.14*sand));
    }
    float wave=sin(.78*p.y+sin(p.x*.47)+sin(p.y*.41)+.47*p.x);
    return c*(1.+sand+.034*wave);
  }
  if (kind == 46) {
    // Run the mosaic continuously round each pen, including across
    // independently triangulated wall segments.
    float h=rioP.y;
    float u=atan(p.y-40.,abs(p.x)-59.)*8.;
    vec2 v=vec2(u/3.7,h/1.45);
    v.x+=.5*mod(floor(v.y),2.);
    float edge=max(seam(v.x,.019),seam(v.y,.025));
    float band=abs(h-7.);
    float zig=abs(fract(u*.41)-.5)*1.48;
    vec3 gold=vec3(.97,.53,.118);
    vec3 tile=mix(vec3(.34,.085,.095),vec3(.92,.39,.066),smoothstep(.68,.8,band+zig));
    tile=mix(tile,gold,1.-smoothstep(.055,.124,abs(zig+band-.74)));
    tile=mix(tile,gold,smoothstep(.55,.67,band));
    tile=mix(tile,vec3(.052,.39,.42),smoothstep(.75,.84,band)*(1.-smoothstep(1.16,1.25,band)));
    float shade=1.-.34*smoothstep(56.,65.,abs(p.x));
    return mix(tile,c,smoothstep(1.37,1.46,band))*shade*(1.-.3*edge+.09*grain(floor(v)+.5));
  }
  if (kind == 47) {
    // Wrap the inlay around the whole fence. The two mirrored zigzags
    // overlap at their tips, leaving pale diamonds on the violet ribbon.
    float h=rioP.y;
    float u=atan(p.x,p.y-40.)*(96./6.2831853);
    float zig=abs(fract(u)-.5)*2.-.5;
    float ribbon=abs(h-4.05);
    float inlay=1.-smoothstep(.22,.27,ribbon);
    float fillet=1.-smoothstep(.03,.075,abs(ribbon-.31));
    vec3 ceramic=mix(vec3(.33,.26,.59),vec3(.5,.38,.68),smoothstep(-.035,.035,h-4.05-.34*zig));
    ceramic+=.33*(1.-smoothstep(.01,.069,abs(ribbon-.34*zig)));
    // Two scalloped limestone courses over a lower run of small bricks.
    float scallop=abs(fract(u+.25)-.5);
    float rise=.18*scallop+1.05*scallop*scallop;
    float wear=.23*grain(p*.67)+.11*grain(vec2(u*7.,h*2.));
    float lower=h-rise+wear;
    float upper=h-rise*.82+wear*.32;
    float joint=max(seam(h/.51,.037),seam(u*1.5+.5*floor(h/.51),.018));
    vec3 brick=c*vec3(.35,.21,.23)*(1.-.38*joint);
    vec3 stone=c*vec3(.58,.46,.41);
    c=mix(brick,stone,smoothstep(.74,.87,lower));
    c=mix(c,c*vec3(1.43,1.59,1.71),smoothstep(2.22,2.3,upper));
    c*=1.-.17*(1.-smoothstep(.014,.08,abs(upper-2.23)));
    c=mix(c,c*ceramic,inlay);
    c*=1.+.18*fillet+.13*grain(vec2(u*4.,h)*1.3);
    return c*(1.+.24*smoothstep(4.51,4.64,h));
  }
  if(kind==48 || kind==50) {
    vec2 v=rioPanel/vec2(2.7,1.42);
    v.x+=.5*mod(floor(v.y),2.);
    float joint=max(seam(v.x,.023),seam(v.y,.037));
    float block=.16*grain(floor(v)+.5)-.38*joint+.07*seam(v.y-.07,.03);
    if(kind==48) return c*(1.+.064*grain(rioPanel*1.7)+block);
    // Broad patches of exposed masonry and a shallow scalloped cornice.
    // Anchor wear in world space so successive panels have different breaks.
    vec2 wall=vec2(p.x*.82-p.y*.64,rioPanel.y)+.37*p;
    float wear=grain(wall*vec2(.083,.051))+.32*grain(wall*.24)+.14*grain(wall*.55);
    float brick=1.-smoothstep(-.124,-.106,wear);
    float lip=1.-smoothstep(.002,.026,abs(wear+.115));
    float arc=length(vec2(fract(rioPanel.x/2.34)-.5,(rioPanel.y-1.98)/2.34));
    float moulding=1.-smoothstep(.026,.068,abs(arc-.52));
    vec3 plaster=c*(1.+.09*grain(rioPanel*.89)-.38*moulding*step(rioPanel.y,2.)+.21*lip*smoothstep(2.,2.22,rioPanel.y));
    return mix(plaster,c*vec3(.43,.36,.38)*(1.+block),brick*smoothstep(2.,2.22,rioPanel.y));
  }
`;

const patterns = (garden, jungle, palace) => `
uniform sampler2D rioNoise;
uniform float rioTime;
uniform bool rioNight;
${palace ? 'uniform sampler2D soilEdge; uniform vec3 outerSand;' : ''}
${jungle ? 'uniform sampler2D soilEdge; uniform vec3 jungleGrass; uniform vec3 jungleDirt;' : ''}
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
  ${garden ? gardenPatterns : ''}
  ${jungle ? junglePatterns : ''}
  ${palace ? palacePatterns : ''}
  if (kind == 22 || kind == 23) {
    if (kind == 23) {
      // A narrow kraft edge around each cut panel and a pale folded lip.
      // The screen-space filter softens the seams as the park recedes.
      float edge = max(seam(rioPanel.x,.033),seam(rioPanel.y,.016));
      float fold = max(seam(rioPanel.x-.059,.019),seam(rioPanel.y+.036,.012));
      c *= mix(vec3(1.),vec3(.55,.47,.35),edge) * (1. + .14*fold);
    }
    // Fine channels on the folded card and painted boards. Fade before aliasing.
    float fold = (rioP.x + rioP.z*.36 + rioP.y*.18)*3.;
    float rib = cos(fold*6.283185)*(1.-smoothstep(.16,.48,fwidth(fold)));
    float pulp = grain((rioP.xy+rioP.z*.37)*2.1);
    return c*(1.16+.091*rib+.09*pulp);
  }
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
  if (kind == 18) {
    c *= 1. + detail;
  } else if (kind == 15) {
    // Mottled, continuous meadow under the diamond and the cut-grass motif.
    float sun = 1.22 - .37 * smoothstep(18.,78.,length(p-vec2(0.,24.)));
    c *= sun + .63*detail + .11*grain(p*.18);
  } else if (kind == 7) {
    c *= 1. + detail*.64 + .032*sin(p.y*3.+sin(p.x*.5));
  } else {
    c *= 1. + detail*1.3;
  }
  return c;
}
`;

// Cache the distance to the SVG soil contours in quarter-metre cells.
// Only visit a 2.5 m strip around each segment. No per-frame path work.
function soilDistances(paths, banks = []) {
  const width = 384,
    height = 512,
    band = 10;
  const data = new Uint8Array(width * height * 2).fill(255);
  for (const [i, path] of [...paths, ...banks].entries()) {
    // The two river strips run in opposite directions along the grass.
    // Red stores distance to grass, green to the water edge.
    const bank = i - paths.length;
    const points = path
      .getPoints()
      .map((p) => p.clone().add(new THREE.Vector2(48, 20)).multiplyScalar(4).subScalar(0.5));
    let a = points.at(-1);
    for (const b of points) {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        length2 = dx * dx + dy * dy;
      const wet = (bank === 0 && dx > 0) || (bank === 1 && dx < 0);
      if (!length2) {
        a = b;
        continue;
      }
      const left = Math.max(0, Math.floor(Math.min(a.x, b.x)) - band);
      const top = Math.max(0, Math.floor(Math.min(a.y, b.y)) - band);
      const right = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x)) + band);
      const bottom = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y)) + band);
      for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) {
          const u = x - a.x,
            v = y - a.y;
          const t = THREE.MathUtils.clamp((u * dx + v * dy) / length2, 0, 1);
          const r = Math.sqrt((u - t * dx) ** 2 + (v - t * dy) ** 2);
          const k = 2 * (y * width + x) + Number(wet);
          data[k] = Math.min(data[k], Math.round((r * 255) / band));
        }
      a = b;
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createSurfaces(islandNight = false, park) {
  const time = { value: 0 };
  const tile = noiseTile();
  const soilEdge = { value: null },
    jungleGrass = { value: new THREE.Color() },
    jungleDirt = { value: new THREE.Color() };
  const outerSand = { value: new THREE.Color() };
  const shaderPatterns = patterns(park === 'garden', park === 'jungle', park === 'palace');
  function shade(material, kind) {
    // A constant attribute for a vector layer, per-triangle data for the bowl.
    const mode = kind ? kinds.indexOf(kind) : -1;
    material.customProgramCacheKey = () =>
      'rio-surface-' + mode + (['garden', 'jungle', 'palace'].includes(park) ? '-' + park : '');
    material.onBeforeCompile = (shader) => {
      shader.uniforms.rioNoise = { value: tile };
      shader.uniforms.rioTime = time;
      if (park === 'palace') Object.assign(shader.uniforms, { soilEdge, outerSand });
      if (park === 'jungle') Object.assign(shader.uniforms, { soilEdge, jungleGrass, jungleDirt });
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
        rioPanel = ${mode < 0 || kind === 'cardboard' || kind === 'boxwood' || kind === 'cascade' || kind === 'river' || kind === 'staves' || kind === 'lumber' || kind === 'millstone' || kind === 'palaceStone' || kind === 'stucco' || (mode >= 24 && mode <= 27) ? 'uv' : 'rioP.xz'};
      `,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + shaderPatterns)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb = finishSurface(diffuseColor.rgb);',
        );
    };
  }
  return {
    time,
    noise: tile,
    shade,
    setFanEdge(contour, sand) {
      soilEdge.value = soilDistances([contour]);
      outerSand.value.setStyle(sand);
    },
    setSoilEdge(paths, banks, grass, dirt, tint) {
      soilEdge.value = soilDistances(paths, banks);
      jungleGrass.value.setStyle(grass).multiply(tint);
      jungleDirt.value.setStyle(dirt).multiply(tint);
    },
    id: (kind) => kinds.indexOf(kind),
    update(ms) {
      time.value = ms / 1000;
    },
    dispose() {
      tile.dispose();
      soilEdge.value?.dispose();
    },
  };
}

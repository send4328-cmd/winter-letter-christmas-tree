
function startFullTree(session) {
'use strict';
const { THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = NoelGraphics;
const TAU = 2 * Math.PI;

// 交互层每帧写入：鼠标按住时星尘向外扩散的程度（0 归位，1 完全散开）。
let holdLevel = 0;
// 音乐律动：beat-env.js 里 20ms 一帧的低频能量，重拍时粒子跳一下、亮一档。
let beatLevel = 0;
let beatStamp = 0;
// 装饰物（苹果、灯笼、彩球、相框）的慢版律动：只在强拍摆一下，两次之间留间隔。
let beatAccent = 0;
let accentCool = 0;
const beatBytes = (() => {
  const env = window.__noelBeatEnv;
  if (!env || !env.data) return null;
  const text = atob(env.data);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
})();
const BEAT_HOP = (window.__noelBeatEnv && window.__noelBeatEnv.hop) || .02;
const BEAT_STRIDE = (window.__noelBeatEnv && window.__noelBeatEnv.stride) || 1;

function sampleBeat() {
  // 截图 / 调试用：把律动锁在指定强度
  if (window.__noelBeatHold != null) { beatLevel = +window.__noelBeatHold; }
  if (window.__noelAccentHold != null) beatAccent = +window.__noelAccentHold;
  if (window.__noelBeatHold != null) return;
  let target = 0;
  const audio = window.__noelAudio;
  if (beatBytes && audio && !audio.paused && !audio.muted) {
    const index = Math.floor(audio.currentTime / BEAT_HOP);
    if (index >= 0 && index < beatBytes.length / BEAT_STRIDE) {
      const at = index * BEAT_STRIDE;
      const pulse = Math.pow(beatBytes[at] / 255, .70);
      const energy = BEAT_STRIDE > 1 ? beatBytes[at + 1] / 255 : 0;
      // 响度垫底给持续微光，起音带来明显的跳与亮
      target = Math.min(1.08, energy * .26 + pulse * .92);
    }
  }
  const now = performance.now();
  const dt = beatStamp ? Math.min(.1, (now - beatStamp) / 1000) : .016;
  beatStamp = now;
  // 起得快、落得慢，像鼓点的余震；扩散与旋转不受影响。
  const k = target > beatLevel ? .55 : Math.min(1, dt * 7);
  beatLevel += (target - beatLevel) * k;
  if (beatLevel < .0015) beatLevel = 0;

  // 装饰物只跟强拍：两次之间至少隔 0.9s，摆完慢慢回落，不会跟着每一拍抖。
  accentCool = Math.max(0, accentCool - dt);
  if (window.__noelAccentHold == null && target > .52 && accentCool <= 0) {
    beatAccent = 1;
    accentCool = .9 + Math.random() * .55;
  }
  if (window.__noelAccentHold == null) {
    beatAccent += (0 - beatAccent) * Math.min(1, dt * 1.15);
    if (beatAccent < .0015) beatAccent = 0;
  }
}
window.__noelBeat = value => { window.__noelBeatHold = value; };
window.__noelBeatValue = () => beatLevel;
window.__noelAccent = value => { window.__noelAccentHold = value; };
window.__noelAccentValue = () => beatAccent;

// 粒子资源与取样
// Give each layer its own repeatable stream, independent of render timing.
function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function pointGeometry(positions, attributes = {}) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, [values, width]] of Object.entries({position: [positions, 3], ...attributes})) {
    const array = values instanceof Float32Array ? values : new Float32Array(values);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, width));
  }
  return geometry;
}

function glowMaterial(settings) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    ...settings
  });
}

// Shader vertices can move beyond their seeded bounds during the camera pass.
function particleCloud(geometry, material, order, name = '') {
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = order;
  cloud.name = name;
  return cloud;
}

function trackBufferHeight(cloud, uniform) {
  const size = new THREE.Vector2();
  cloud.onBeforeRender = renderer => { uniform.value = renderer.getDrawingBufferSize(size).y; };
}

// 开场微尘
const ORIGIN = [0, -3.55, .22];

// Each stand of dust has its own depth, length, tilt and pockets of denser material.
// Nearby strands can overlap on screen and separate again when the camera moves.
const dustBanks = [
  // x, centre y, depth, vertical reach, horizontal spread
  [-6.15, -2.85, -2.8, 6.9, .81],
  [-3.77, -1.00, -4.1, 5.6, .52],
  [-2.15, -3.00, -1.65, 3.8, .42],
  [-1.18, -1.85, -2.45, 4.6, .48],
  [-.26, -2.83, -.82, 3.5, .39],
  [.63, -3.81, -3.65, 4.5, .89],
  [1.49, -2.17, .43, 3.8, .37],
  [3.35, -1.72, -3.05, 6.0, .70],
  [5.43, -3.08, -2.05, 4.9, .52],
  [7.30, -1.84, -4.33, 6.2, .93],
];

function seedDust(count) {
  const random = seededRandom(0xe751aaf1);
  const normal = () => (random() + random() + random() + random() - 2) * 1.732;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const grains = new Float32Array(count * 4);
  const motion = new Float32Array(count * 4);
  const filaments = [];

  dustBanks.forEach(([x,y,z,length,spread], bank) => {
    const phase = random() * TAU;
    const count = 5 + Math.floor(random() * 5);
    for (let j = 0; j < count; j++) {
      filaments.push({
        x: x + normal() * spread * .50, y: y + normal() * .36, z: z + normal() * .52,
        length: length * (.62 + .64*random()), width: spread * (.07 + .46 * random()**2),
        tilt: .10 * Math.sin(phase) + .084 * normal(), bow: .16 + random() * .31,
        phase: phase + .23*normal(), bank, knot: .2 + .61*random(),
      });
    }
  });

  for (let i = 0; i < count; i++) {
    const strand = filaments[Math.floor(random() * filaments.length)];
    const haze = random() < .17;
    // Interrupted sections of a stream interleave with its more dispersed grains.
    const u = random() < .48 ? random() : THREE.MathUtils.clamp(strand.knot + .19*normal(), 0, 1);
    const dy = (u - .5) * strand.length;
    const pocket = .58 + .42 * Math.cos(dy * 2.2 + strand.phase);
    const width = strand.width * (.7 + 1.06 * pocket);
    let x = strand.x + dy * strand.tilt + strand.bow * Math.sin(dy * .77 + strand.phase)
      + .084 * Math.sin(2.02*dy + strand.phase) + width*normal();
    let y = strand.y + dy + .12*normal();
    let z = strand.z + .52 * Math.sin(dy * .61 - strand.phase) + normal()*(.08 + .58*width);
    if (haze) {
      x = (random() - .5) * 17.5;
      y = -2.48 + (random() - .5) * 9.1;
      z = -6.4 + 8.36*random();
    }
    positions.set([x,y,z],i*3);
    const near = THREE.MathUtils.clamp((z + 6.1) / 7.9,0,1);
    const pearl = random();
    const hue = random();
    // Values here are radiance in linear RGB. Most grains stay beneath the bloom threshold.
    let tint = [.22,.36,.33];
    if (strand.bank === 4 || strand.bank === 8) tint = [.23,.38,.29];
    if (hue < .029) tint = [.42,.21,.29];
    else if (hue > .972) tint = [.50,.39,.24];
    else if (pearl > .983) tint = [.63,.71,.64];
    colors.set(tint, i*3);
    const luminosity = (.32 + .49*random() + .43*pocket) * (haze ? .66 : 1);
    const size = .96 + .89*near + .79*(pearl**4) + 4.2*(pearl**60);
    grains.set([size,luminosity,near,random() * TAU], i*4);
    const reach = Math.exp(-.16*x*x - .052*(y - ORIGIN[1])**2);
    const stream = !haze && random() < .18 + .65 * reach;
    motion.set([strand.phase,random(),stream ? 1 : 0,random()], i*4);
  }

  return pointGeometry(positions, {dustColor: [colors, 3], grain: [grains, 4], flow: [motion, 4]});
}

function createPrelude(scene) {
  const uniforms = {
    t: {value:0}, ratio: {value:Math.min(window.devicePixelRatio || 1, 1.6)},
    origin: {value:new THREE.Vector3(...ORIGIN)},
  };
  const material = glowMaterial({
    uniforms, depthTest: true,
    vertexShader: `
      uniform float t, ratio;
      uniform vec3 origin;
      attribute vec3 dustColor;
      attribute vec4 grain, flow;
      varying vec3 tint;
      varying float alpha;
      void main() {
        float localTime = min(t, 5.0);
        float seed = grain.w;
        vec3 p = position;
        p.y -= localTime * (.055 + .10*grain.z + .065*flow.w);
        p.x += .13*(sin(position.y*.72 + flow.x + localTime*.48) - sin(position.y*.72 + flow.x));
        p.x += .035*(sin(seed + localTime*.85) - sin(seed));
        p.z += .085*(cos(position.y*.59 + seed + localTime*.38) - cos(position.y*.59 + seed));

        float converge = flow.z * smoothstep(1.73+.35*flow.y, 2.88+.30*flow.y, t);
        // The two banks fold in along gentle crosscurrents, arriving over several frames.
        // Leave a small depth cloud and taper each grain as it passes into the rising stream.
        vec3 capture = origin + vec3(.104*cos(seed), .14*sin(seed*1.36), .1*sin(seed*2.12));
        float curve = sin(3.14159265*converge);
        p = mix(p,capture,converge);
        p.x += curve*(.29*sin(flow.x) - .12*(position.y-origin.y));
        p.y += curve*(.34*sin(.66*position.x+flow.x) - .16);
        p.z += curve*(.28*cos(seed)+.22);

        float glimmer = .78+.22*sin(seed + localTime*(1.24+.56*flow.w));
        float spark = pow(max(0.,sin(1.76*seed + .87*localTime)),12.);
        float captured = smoothstep(.68,1.,converge);
        alpha = grain.y*(.19+.39*grain.z)*glimmer*(1.-.957*captured);
        alpha *= (.82+.58*smoothstep(0.,1.62,t))*(1.-smoothstep(3.10,4.90,t));
        tint = dustColor*(.77+.31*spark) + vec3(.045,.043,.033)*curve;

        vec4 view = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*view;
        float depthScale = clamp(9./max(1.,-view.z),.63,1.38);
        gl_PointSize = ratio * max(1.,grain.x*depthScale*(1.-.37*captured));
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying float alpha;
      void main() {
        vec2 q = 2.*gl_PointCoord-1.;
        float r2 = dot(q,q);
        if(r2>=1.) discard;
        float core = exp(-4.3*r2);
        float edge = 1.-smoothstep(.45,1.,r2);
        gl_FragColor = vec4(tint,alpha*core*edge);
      }
    `,
  });
  const count = window.innerWidth < 700 ? 16500 : 22500;
  const grains = particleCloud(seedDust(count),material, 0);
  scene.add(grains);
  return {update(time) {
    uniforms.t.value = time;
    grains.visible = time < 4.90;
  }};
}

// 轨迹与时间线
// The flying threads and their destinations sample the same twelve continuous curves.
const FLIGHT_START = 2.65;
const FLIGHT_END = 5.65;
const ROUTE_END = 9.40;
// The copper current reaches the ground before the last skirt of green settles.
const WOOD_START = 8.48;
const WOOD_TOUCH = 9.25;
const WOOD_SET = 10.50;
const CREST_END = 11.65;
const STAR_IMPACT = 12.02;
const STAR_POSITION = [0, 4.10, .14];
const HALO_DURATION = 3.0;
function skyWaveRadius(time) {
  const progress = Math.max(0, Math.min(1, (time-STAR_IMPACT)/HALO_DURATION));
  return 36*(1-(1-progress)**1.24);
}
const LIGHT_COLORS = [0x8390aa, 0xc5a77d, 0x8daab9, 0xb37483];

const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const flightProgress = t => clamp((t - FLIGHT_START) / (FLIGHT_END - FLIGHT_START));
const routeProgress = t => clamp((t - FLIGHT_END) / (ROUTE_END - FLIGHT_END));

function sampleFlight(progress, lane, out = []) {
  const p = clamp(progress);
  const family = lane % 4;
  const strand = Math.floor(lane / 4);
  const turn = TAU * (2.48 * p - 0.075 * Math.sin(TAU * p) + 0.028 * Math.sin(2 * TAU * p));
  const window = Math.sin(Math.PI * p) ** 0.76;
  const azimuth = family * TAU / 4 + strand * 0.39 + TAU * (1.92 * p + 0.14 * Math.sin(p * Math.PI));
  const spread = smooth(p / 0.19) * (0.18 + 0.32 * window + 0.18 * Math.sin(1.45 * TAU * p) ** 2) * (0.78 + 0.20 * strand);
  out[0] = ((1.51 + 0.40 * Math.sin(1.35 * TAU * p + 0.4)) * window) * Math.sin(turn)
    + spread * Math.cos(azimuth);
  out[1] = -3.55 + 7.31 * p + spread * (0.59 * Math.sin(azimuth) + 0.12 * Math.cos(azimuth));
  out[2] = 0.22 + window * (1.31 * Math.cos(turn) - 0.12) + spread * Math.sin(azimuth);
  return out;
}

const crown = Array.from({ length: 12 }, (_, lane) => sampleFlight(1, lane));

function sampleRoute(lane, progress, out = []) {
  const q = clamp(progress);
  const family = lane % 4;
  const strand = Math.floor(lane / 4);
  const top = crown[lane];
  // Green boughs fan out in three directions. Gold threads share a narrow sweep.
  // The lamp and ornament routes thread across different faces of the tree.
  let turns, phase, radiusScale;
  if (family === 0) {
    turns = 0.83; phase = 0.92 + strand * TAU / 3; radiusScale = 0.69;
  } else if (family === 1) {
    turns = 3.60; phase = 1.76 + (strand - 1) * 0.105; radiusScale = 1.005 + strand * 0.007;
  } else if (family === 2) {
    turns = -1.73; phase = 1.1 + strand * TAU / 3; radiusScale = 1.004;
  } else {
    turns = 1.21; phase = -0.52 + strand * TAU / 3; radiusScale = 0.995;
  }
  const angle = phase + TAU * turns * q;
  const radius = radiusScale * (0.10 + 2.98 * q ** 0.94);
  const inherit = 1 - smooth(q / 0.16);
  const envelope = 1 - inherit;
  out[0] = radius * Math.cos(angle) * envelope + top[0] * inherit;
  out[2] = 0.85 * radius * Math.sin(angle) * envelope + top[2] * inherit;
  out[1] = 3.76 - 7.16 * q - 0.085 * out[2] * envelope
    + (top[1] - 3.76) * inherit + 0.115 * Math.sin(Math.PI * Math.min(q / 0.14, 1)) * inherit;
  return out;
}

// 上升光流
const laneCount = 12;
const samples = 1000;
const travel = ROUTE_END - FLIGHT_START;

// Bake positions in seconds and transport a local coordinate frame down each
// curve. The grains can take independent paths through its cross-section even
// when the camera passes through it or the route changes direction at the tip.
function makeFlowMap() {
  const table = new Float32Array(samples * laneCount * 3 * 4);
  const write = (row, i, x, y, z) => {
    const k = 4 * (row * samples + i);
    table[k] = x;
    table[k + 1] = y;
    table[k + 2] = z;
  };
  const point = [0, 0, 0];
  const normal = new THREE.Vector3(), tangent = new THREE.Vector3(), previous = new THREE.Vector3();
  for (let lane = 0; lane < laneCount; lane++) {
    for (let i = 0; i < samples; i++) {
      const time = FLIGHT_START + travel * i / (samples - 1);
      if (time < FLIGHT_END) sampleFlight(flightProgress(time), lane, point);
      else sampleRoute(lane, routeProgress(time), point);
      write(lane, i, point[0], point[1], point[2]);
    }
    normal.set(1, 0, 0);
    previous.set(0, 1, 0);
    for (let i = 0; i < samples; i++) {
      const j = 4 * (lane * samples + Math.min(samples - 1, i + 1));
      const k = 4 * (lane * samples + Math.max(0, i - 1));
      tangent.set(table[j] - table[k], table[j + 1] - table[k + 1], table[j + 2] - table[k + 2]);
      if (tangent.lengthSq() < 1e-12) tangent.copy(previous);
      tangent.normalize();
      previous.copy(tangent);
      normal.addScaledVector(tangent, -normal.dot(tangent));
      if (normal.lengthSq() < 1e-6) {
        normal.set(0, 0, 1);
        normal.addScaledVector(tangent, -normal.dot(tangent));
      }
      normal.normalize();
      write(laneCount + lane, i, tangent.x, tangent.y, tangent.z);
      write(2 * laneCount + lane, i, normal.x, normal.y, normal.z);
    }
  }
  const texture = new THREE.DataTexture(table, samples, laneCount * 3, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

const colorFamilies = [
  ['#363f5e', '#8494b0', '#d2d6e4'],
  ['#6d604a', '#b4a27c', '#e9dcbd'],
  ['#414c68', '#86a6c0', '#d6d9ec'],
  ['#725957', '#a07c7b', '#d6bab0'],
].map(tones => tones.map(hex => new THREE.Color(hex)));

// Each lane carries many irregular knots of grains. Their timings and orbits
// are shared only inside a knot, leaving dark intervals between clusters.
function makeSeeds() {
  const random = seededRandom(56829);
  const position = [], group = [], character = [], color = [];
  const count = typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches ? 14100 : 20400;
  const knots = Array.from({length: laneCount}, () => Array.from({length: 22}, (_, k) => ({
    lag: k === 0 ? -.042 : .045 + 1.47 * (k/21)**1.65 + .055 * (random()-.5),
    phase: random() * Math.PI * 2,
    speed: .70 + random() * 1.65,
  })));
  const ink = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const choice = random();
    const family = choice < .59 ? 0 : choice < .785 ? 1 : choice < .908 ? 2 : 3;
    const lane = family + 4 * Math.floor(random()*3);
    const dust = random() < .36;
    const knotIndex = Math.floor((random() ** 1.25) * 22);
    const knot = knots[lane][knotIndex];
    const angle = random() * Math.PI * 2;
    // A Gaussian mixture gives each knot a dense heart and sparse outskirts.
    const radius = Math.min(2.9, Math.sqrt(-2*Math.log(.002 + .998*random()))) * .65;
    const flightOffset = dust ? random()*travel
      : knot.lag + (random()+random()-1) * (.043 + .035*knot.lag);
    position.push(radius*Math.cos(angle), radius*Math.sin(angle), random());
    group.push(lane, flightOffset, knot.phase, knot.speed);
    const scout = !dust && random() < .12;
    const age = random();
    character.push(dust ? 1 : 0, scout ? 1 : 0, .24+age*1.07, .0065 + .019*random()**2);
    const palette = colorFamilies[family];
    const gleam = random();
    ink.copy(palette[0]).lerp(palette[1], .27 + .73*random());
    if (gleam > .76) ink.lerp(palette[2], (gleam-.76) / .24);
    // A few silver grains catch light as they turn. The rest hold their body color.
    ink.multiplyScalar((gleam > .985 ? 1.55 : .95) * (.76 + .46*random()));
    color.push(ink.r, ink.g, ink.b);
  }
  return pointGeometry(position, {
    aGroup: [group, 4], aCharacter: [character, 4], aColor: [color, 3]
  });
}

const grainVertex = /* glsl */ `
  attribute vec4 aGroup, aCharacter;
  attribute vec3 aColor;
  uniform sampler2D uFlow;
  uniform float uTime, uDpr, uBufferHeight;
  varying vec3 vColor;
  varying float vAlpha, vAngle, vAspect;

  const float start = ${FLIGHT_START.toFixed(4)};
  const float tip = ${FLIGHT_END.toFixed(4)};
  const float finish = ${ROUTE_END.toFixed(4)};
  const float duration = finish-start;

  vec3 readFlow(float column, float row){
    return texture2D(uFlow, vec2((column+.5)/${samples.toFixed(1)}, (row+.5)/36.)).xyz;
  }
  void main(){
    float elapsed=uTime-start;
    float lane=aGroup.x, phase=aGroup.z, rate=aGroup.w, seed=position.z;
    bool deposited=aCharacter.x>.5;
    float scatter=aCharacter.y;
    // A scout surges ahead, peels away on the outside, and falls back into
    // the same group. The phase is individual but its group carries it along.
    float dart=.5+.5*sin(elapsed*(2.85+rate)+phase+seed*3.2);
    dart=pow(dart,3.);
    float meander=.037*sin(elapsed*(1.9+rate)+phase)
                 +.014*sin(elapsed*4.2+seed*15.0);
    float lag=aGroup.y-meander-scatter*(.185*dart-.035);
    float arrival=deposited ? start+aGroup.y : uTime-lag;
    float age=deposited ? uTime-arrival : max(lag,0.);
    float travelAt=clamp((arrival-start)/duration,0.,1.);
    float index=travelAt*${(samples-1).toFixed(1)};
    float column=min(${(samples-2).toFixed(1)},floor(index));
    float fraction=index-column;
    vec3 spine=mix(readFlow(column,lane),readFlow(column+1.,lane),fraction);
    vec3 tangent=readFlow(column,lane+12.);
    vec3 normal=readFlow(column,lane+24.);
    vec3 binormal=cross(tangent,normal);

    float envelope=smoothstep(start-.01,start+.31,arrival);
    float onTree=smoothstep(tip-.05,tip+.55,arrival);
    float clumpWave=.5+.5*sin(arrival*4.3+phase+rate);
    float width=mix(.19,.128,onTree)*(.72+.53*clumpWave);
    float roll=phase+elapsed*rate*.74+travelAt*10.5;
    float cs=cos(roll), sn=sin(roll);
    vec2 initial=mat2(cs,sn,-sn,cs)*position.xy;
    vec2 bias=vec2(cos(phase + arrival*2.3),sin(phase - arrival*2.9)) * width*.64;
    vec2 spread=initial*width + bias;
    float stirring=sin(elapsed*3.2+seed*18.+arrival*4.4);
    spread += vec2(stirring, cos(elapsed*2.75+phase+seed*15.)) *
                    (.017 + scatter*dart*.175);
    spread *= 1.+min(age,1.4)*.24;
    // Part of each clump curls into a narrow bright eddy inside the wider sand.
    float eddy=smoothstep(.74,.96,seed)*(1.-aCharacter.x);
    spread=mix(spread,.34*spread+width*.22*vec2(cos(roll),sin(roll)),eddy);
    if (deposited){
      // Fallen grains lag behind and drift out into a widening, irregular wake.
      float drift=max(0.,age);
      spread += vec2(initial.x*.44, initial.y*.32)*drift
                + .12*drift*vec2(sin(phase+age*2.),cos(seed*11.+age*1.5));
      spine.y -= .16*drift*drift;
      spine -= tangent*(.035+.065*seed)*drift;
    }
    // Narrow both ends to let the tracers pass into their respective ornament.
    float landing=mix(1.,.34,smoothstep(finish-.46,finish,arrival));
    vec3 world=spine + (normal*spread.x + binormal*spread.y)*envelope*landing;
    vec4 mv=modelViewMatrix*vec4(world,1.);
    gl_Position=projectionMatrix*mv;

    float life;
    if (deposited){
      life=smoothstep(0.,.07,age)*(1.-smoothstep(.12,aCharacter.z,age))*.63;
    }else{
      life=smoothstep(start-.06,start+.18,arrival)*
            (1.-smoothstep(finish-.08,finish+.14,arrival));
      life*=mix(1.,.42,smoothstep(.20,1.5,age));
    }
    life *= smoothstep(start,start+.105,uTime) *
            (1.-smoothstep(finish+.25,finish+1.4,uTime));
    float facet=.83+.17*sin(elapsed*(2.3+rate)+phase+seed*21.);
    float head=1.-smoothstep(-.04,.22,age);
    float catchLight=pow(.5+.5*cos(elapsed*4.8+phase*1.4+seed*6.),12.)*eddy;
    vColor=aColor*facet*(1.13+.68*head+.77*eddy+2.1*catchLight)
      + vec3(.22,.27,.225)*catchLight;
    vAlpha=life*(.46+.43*seed);
    vAspect=.54+.40*seed;
    vec2 tView=(mat3(modelViewMatrix)*tangent).xy;
    vAngle=atan(tView.y,tView.x)+.55*stirring;
    float pixelScale=uBufferHeight*.5*projectionMatrix[1][1]/max(.001,gl_Position.w);
    float diameter=pixelScale*aCharacter.w*(deposited?.75:1.)*(1.+.34*catchLight);
    gl_PointSize=clamp(diameter,1.08*uDpr,6.7*uDpr);
    if(vAlpha<.002) gl_Position=vec4(2.,2.,2.,1.);
  }`;

const grainFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha, vAngle, vAspect;
  void main(){
    vec2 p=gl_PointCoord-.5;
    p.y=-p.y;
    float c=cos(vAngle),s=sin(vAngle);
    p=mat2(c,-s,s,c)*p;
    float radius=length(vec2(p.x,p.y/vAspect));
    if(radius>.5) discard;
    float coverage=(1.-smoothstep(.16,.50,radius))*vAlpha;
    gl_FragColor=vec4(vColor,coverage);
  }`;

function createComet(scene) {
  const uniforms = {
    uFlow: {value: makeFlowMap()},
    uTime: {value: 0},
    uDpr: {value: 1},
    uBufferHeight: {value: 720},
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: grainVertex, fragmentShader: grainFragment,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.NormalBlending,
  });
  const grains = particleCloud(makeSeeds(), material, 6);
  trackBufferHeight(grains, uniforms.uBufferHeight);
  grains.visible = false;
  scene.add(grains);
  return {update(time, pixelRatio) {
    uniforms.uTime.value = time;
    uniforms.uDpr.value = pixelRatio;
    grains.visible = time >= FLIGHT_START && time < ROUTE_END + 1.4;
  }};
}

// 灯串与挂饰
const arrival = q => FLIGHT_END + (ROUTE_END - FLIGHT_END) * q;
const noise = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function lampJewels(uniforms) {
  const positions = [], timings = [], styles = [];
  function light(point, birth, size, intensity, kind, seed) {
    positions.push(...point);
    const height = THREE.MathUtils.clamp((point[1] + 3.52) / 7.27, 0, 1);
    const crestTime = THREE.MathUtils.lerp(WOOD_SET, CREST_END, height);
    // Large gold beads and a few blue lamps pick up the passing branch light.
    const crestGain = kind === 0 ? .48 * THREE.MathUtils.smoothstep(size, 3.25, 3.65)
      : .76 * THREE.MathUtils.smoothstep(seed, .45, .85);
    timings.push(birth, seed, crestTime, crestGain);
    styles.push(size, intensity, kind);
  }

  // The central gold thread cools to a continuous chain. Its two filaments
  // leave individual beads on either side, with the back half hidden by foliage.
  for (const lane of [1, 5, 9]) {
    const count = lane === 5 ? 1375 : 208;
    for (let i = 0; i < count; i++) {
      const q = 0.048 + 0.935 * i / count;
      const point = sampleRoute(lane, q);
      point[1] += (noise(i*31+lane)-.5)*.021;
      point[0] += (noise(i*17+lane)-.5)*.023;
      const depth = point[2] / (0.12 + 2.51 * q);
      // 背面同样留珠子，只把亮度压到三成多，绕到背后才看得到一圈金线。
      const front = .34 + .66 * THREE.MathUtils.smoothstep(depth, -0.24, 0.37);
      const seed = noise(i + 613 * lane);
      const bead = lane !== 5;
      light(point, arrival(q), bead ? 2.1 + seed * 1.6 : 1.25 + seed * 1.05,
        front * (bead ? 0.44 + seed * 0.49 : 0.17 + 0.18*seed), 0, seed);
      if (bead && i % 17 === 0) light(point, arrival(q), 11, front * 0.57, 1, seed);
    }
  }

  // Each lamp ignites as the ice-blue leader crosses its socket.
  for (const lane of [2, 6, 10]) {
    for (let i = 0; i < 29; i++) {
      const seed = noise(190 * lane + i);
      const q = 0.11 + 0.84 * ((i + 0.12 + 0.68 * seed) / 29) ** 0.85;
      const point = sampleRoute(lane, q);
      // 背面的灯保留，按深度压暗，转到背后就是另一圈彩灯。
      light(point, arrival(q), 7.5 + 9 * seed,
        (0.59 + 0.27 * seed) * (.44 + .56 * THREE.MathUtils.smoothstep(point[2], -2.6, .55)), 2, seed);
    }
  }

  const geometry = pointGeometry(positions, {timing: [timings, 4], style: [styles, 3]});
  const material = glowMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime, uProjection, uBurst, uBeat, uAccent;
      attribute vec4 timing;
      attribute vec3 style;
      varying float strength, kind;
      void main() {
        float age = uTime - timing.x;
        float lit = smoothstep(-.025,.16,age);
        float glimmer = pow(.5+.5*cos(uTime*(.76+.27*timing.y)+timing.y*63.),8.);
        float crestAge = uTime - timing.z;
        float crest = smoothstep(-.09, .015, crestAge) *
          (1. - smoothstep(.015, .29, crestAge)) * timing.w;
        // 背对镜头的灯压暗，免得隔着一整棵树也亮成一片。
        strength = lit*style.y*(.86+.19*glimmer+.52*exp(-8.*abs(age-.08))+crest)*1.08
          * mix(.44,1.,smoothstep(-.2,.72,dot(normalize(vec3(position.x,0.,position.z)+vec3(.0001)),normalize(cameraPosition-position))))
          * (1.+uAccent*.8);
        kind = style.z;
        vec3 p = position;
        float delay=.18*fract(timing.y*5.71+.37);
        float burst=clamp((uBurst-delay)/(1.-delay),0.,1.);
        if(burst>.0008) {
          float b1=fract(timing.y*17.31+.11)-.5;
          float b2=fract(timing.y*9.73+.27)-.5;
          float b3=fract(timing.y*5.17+.41)-.5;
          vec3 outward=normalize(p-vec3(0.,-.35,0.)+vec3(.0007));
          vec3 away=normalize(outward*.60+normalize(vec3(b1,b2*.82,b3)+vec3(.0001))*.86);
          p+=away*burst*(1.15+3.1*abs(b1));
          p.y+=burst*(.36+.8*abs(b2));
          float spin=burst*(.18+.4*abs(b3));
          float cs=cos(spin), sn=sin(spin);
          p.xz=mat2(cs,sn,-sn,cs)*p.xz;
          strength*=1.+burst*.55;
        }
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize = max(1.,style.x*uProjection*(1.+burst*.30)*(1.+uAccent*.18));
      }`,
    fragmentShader: `
      varying float strength, kind;
      void main() {
        vec2 p = 2.*gl_PointCoord-1.;
        float d = dot(p,p);
        float mask = max(0.,1.-d);
        vec3 c;
        if(kind<.5) c = vec3(1.23,.78,.31)*exp(-4.2*d);
        else {
          float blue = step(1.5,kind);
          vec3 lens = mix(vec3(1.4,.66,.18),vec3(.18,.60,1.18),blue);
          float lobe = exp(-9.*d)*.58 + exp(-2.9*d)*.12;
          float rays = exp(-abs(p.x)*36.-abs(p.y)*6.) + exp(-abs(p.y)*36.-abs(p.x)*6.);
          c = lens*(lobe+.20*rays) + mix(vec3(2.0,1.6,.79),vec3(1.25,1.9,2.3),blue)*exp(-63.*d);
        }
        gl_FragColor = vec4(c*mask,strength);
      }`
  });
  return particleCloud(geometry, material, 7);
}

// The red stream condenses into openwork ornaments. Each dot travels from the
// passing current to a point on the ornament, whose hook is on a real twig.
function hangingOrnaments(pine, uniforms) {
  const positions=[], anchors=[], currents=[], traits=[], pigments=[], keeps=[];
  for (const lane of [3,7,11]) {
    for (let i=0; i<13; i++) {
      const index = lane*13 + i;
      // 扩散时留下几只小灯笼和礼物盒，形状保持原样。
      const kept = ((lane===3 && (i===1 || i===6)) || (lane===7 && (i===2 || i===5))
        || (lane===11 && (i===1 || i===6 || i===9))) ? 1 : 0;
      const seed = noise(i+lane*59);
      const q = .13 + .79*((i+.18+.62*seed)/13)**.86;
      const source = sampleRoute(lane,q);
      const anchor = pine.nearestTwig(...source);
      const size = (.108+.054*q)*(.82+.28*seed);
      const cord = .055+.086*seed;
      const parcel = (lane+i)%4===0;
      const yaw = .23+.52*seed;
      let seq=0;
      const random=()=>noise(++seq+.71*i+lane*193);
      function dot(x,y,z,finish,weight) {
        const c=Math.cos(yaw),s=Math.sin(yaw);
        positions.push(x*c+z*s,y,-x*s+z*c);
        anchors.push(...anchor);
        currents.push(...source);
        keeps.push(kept);
        const depth=.54+.46*THREE.MathUtils.smoothstep((z*c-x*s)/size,-.72,.6);
        traits.push(arrival(q),random(),weight,depth);
        pigments.push(finish,seed);
      }
      for(let k=0;k<11;k++) dot(0,-cord*k/11,0,1,.70+random()*.33);
      if(parcel) {
        const w=.83*size, h=.71*size, d=.61*size;
        for(let k=0;k<208;k++) {
          let x=(2*random()-1)*w, y=(2*random()-1)*h, z=(2*random()-1)*d;
          const edge=k%3;
          if(edge!==0) x=w*Math.sign(x);
          if(edge!==1) y=h*Math.sign(y);
          if(edge!==2) z=d*Math.sign(z);
          dot(x,y-h-cord,z,0,.68+.57*random());
        }
        for(let k=0;k<63;k++) {
          const u=2*random()-1;
          if(k%2) dot(u*w,-cord-h,d,1,.79);
          else dot(0,-cord-h+u*h,d,1,.87);
        }
      } else {
        const center=-cord-1.10*size;
        for(let k=0;k<195;k++) {
          const a=TAU*random();
          const polar=k%5===0 ? (k%2?.95:2.12) + .12*Math.cos(a*5) : Math.acos(2*random()-1);
          const r=size*(.94+.06*random());
          const x=r*Math.cos(a)*Math.sin(polar), y=r*Math.cos(polar), z=r*Math.sin(a)*Math.sin(polar);
          dot(x,center+y,z,k%19===0 ? 2 : 0,.8+.67*random());
        }
        for(let k=0;k<26;k++) {
          const a=TAU*random();
          dot(.25*size*Math.cos(a),-cord-.18*size*random(),.25*size*Math.sin(a),1,.95);
        }
      }
    }
  }
  const geometry = pointGeometry(positions, {
    anchor: [anchors, 3], current: [currents, 3], traits: [traits, 4], pigment: [pigments, 2],
    aKeep: [keeps, 1]
  });
  const material=glowMaterial({
    uniforms,
    vertexShader:`
      uniform float uTime,uProjection,uBurst,uBeat,uAccent;
      attribute vec3 anchor,current;
      attribute vec4 traits;
      attribute vec2 pigment;
      attribute float aKeep;
      varying vec3 col;
      varying float glow;
      void main() {
        float age=uTime-traits.x;
        float seed=traits.y;
        float form=smoothstep(.015,.48+.20*seed,age);
        float rise=sin(3.14159*form);
        vec3 p=mix(current,anchor,form);
        p+=rise*vec3(.042*sin(seed*55.),.105+.04*cos(seed*39.),.07*sin(seed*31.));
        // 平时极慢地晃；强拍时围绕挂点荡起来。相位取自挂点而不是单个粒子，
        // 保证同一个苹果/灯笼/彩球是整体摆动，不会被逐点扭变形。
        float ophase = anchor.x*7.3 + anchor.z*5.1 + anchor.y*3.7;
        float sw1 = .075*sin(uTime*.65 + ophase)
          + uAccent*.48*sin(uTime*2.1 + ophase*1.7);
        vec3 local = position*form;
        local.xy = mat2(cos(sw1),sin(sw1),-sin(sw1),cos(sw1))*local.xy;
        float sw2 = .030*sin(uTime*.70 + ophase*1.3)
          + uAccent*.22*sin(uTime*1.65 + ophase*2.1);
        local.yz = mat2(cos(sw2),sin(sw2),-sin(sw2),cos(sw2))*local.yz;
        p += local + vec3(.012*sin(uTime*.9+ophase)*abs(position.y)*form,0.,0.);
        float burst=uBurst*(1.-aKeep);
        if(aKeep>.5) {
          // 留下的灯笼和礼物盒整体轻缓摆动，但自身形状不变。
          float ang=.10*uBurst;
          float kc=cos(ang), ks=sin(ang);
          p.xz=mat2(kc,ks,-ks,kc)*p.xz;
          p.y+=.045*sin(uTime*.85+seed*20.)*uBurst;
        }
        if(burst>.0008) {
          float b1=fract(seed*17.31+.11)-.5;
          float b2=fract(seed*9.73+.27)-.5;
          float b3=fract(seed*5.17+.41)-.5;
          vec3 outward=normalize(p-vec3(0.,-.35,0.)+vec3(.0007));
          vec3 away=normalize(outward*.60+normalize(vec3(b1,b2*.82,b3)+vec3(.0001))*.86);
          p+=away*burst*(1.15+3.1*abs(b1));
          p.y+=burst*(.36+.8*abs(b2));
          float spin=burst*(.18+.4*abs(b3));
          float cs=cos(spin), sn=sin(spin);
          p.xz=mat2(cs,sn,-sn,cs)*p.xz;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=max(1.,traits.z*uProjection*(1.03+.12*rise)*(1.+burst*.30)*(1.+aKeep*uBurst*.14));
        col=mix(vec3(.51,.047,.118),vec3(.82,.18,.20),seed*seed);
        // 落在树背面的挂饰同样保留，只按朝向压暗，绕过去才亮起来。
        float faceFade=mix(.40,1.,smoothstep(-.18,.78,dot(normalize(vec3(p.x,0.,p.z)+vec3(.0001)),normalize(cameraPosition-p))));
        if(pigment.x>.5) col=pigment.x>1.5 ? vec3(.92,.48,.39) : vec3(.73,.50,.25);
        float pulse=pow(.5+.5*sin(1.1*uTime+seed*28.),9.);
        glow=smoothstep(0.,.16,age)*traits.w*(.66+.25*seed+.38*pulse)*(1.+burst*.5)*(1.+aKeep*uBurst*.75)*1.08*faceFade*(1.+uAccent*.95);
      }`,
    fragmentShader:`
      varying vec3 col; varying float glow;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float d=dot(p,p);
        gl_FragColor=vec4(col,(1.-smoothstep(.12,1.,d))*glow);
      }`
  });
  return particleCloud(geometry,material, 6);
}

function createOrnaments(scene,pine) {
  const uniforms = {uTime:{value:0},uProjection:{value:1},uBurst:{value:0},uBeat:{value:0},uAccent:{value:0}};
  const group = new THREE.Group();
  group.add(lampJewels(uniforms),hangingOrnaments(pine,uniforms));
  scene.add(group);
  return {
    update(t,pixelRatio,pixelHeight,worldHeight) {
      group.visible = t>FLIGHT_END;
      uniforms.uTime.value=t;
      uniforms.uBurst.value=holdLevel;
      uniforms.uBeat.value=beatLevel;
      uniforms.uAccent.value=beatAccent;
      uniforms.uProjection.value=pixelRatio*Math.min(1.7,Math.max(.73,pixelHeight/worldHeight/78));
    }
  };
}

// 树冠
const FLOOR = -3.55;
const HEIGHT = 7.30;
const ROUTE_DURATION = ROUTE_END - FLIGHT_END;

// Outer whorls overlap shorter, shaded boughs that sit between them. Each
// bough is made of separate, tapered clouds which leave small openings.
function scatterCrown(random, compact) {
  const stars = [], lights = [], twigTips = [];
  const boughs = [];
  const tiers = [0, .096, .184, .271, .379, .474, .554, .654, .736, .804, .875, .934, .978];
  const noise = () => random() + random() + random() - 1.5;

  const layers = tiers.map(h => ({h, inner:false}));
  for (let i=0; i<tiers.length-1; i++) {
    const gap=tiers[i+1]-tiers[i];
    layers.push({h:tiers[i]+gap*(.47+.10*Math.sin(i*2.4)), inner:true});
  }
  for (const [tier, {h,inner}] of layers.entries()) {
    const level = -2.60 + 6.34*h;
    // 树冠到树腰的收缩曲线加一段很轻的腰线，避免直线收拢的圆锥感。
    const radius = 3.045 * (1-h)**.795 + .045*Math.sin(Math.PI*h)*(1-h)**.6 + .028;
    const branches = Math.round(inner ? 10.5-4.5*h : 13.7-6.8*h);
    const rotation = tier*2.39996 + random()*.52;
    const eccentricity=inner ? .12*radius : 0;
    const originX=Math.cos(rotation)*eccentricity;
    const originZ=Math.sin(rotation)*eccentricity*.84;
    for (let branch=0; branch<branches; branch++) {
      const angle = rotation + TAU*(branch + .43*random())/branches;
      const extent = radius*(inner ? .53+.29*random() : .79+.218*random());
      const rootY = level + (random()-.5)*(.075 + (inner ? .45 : .32)*(1-h));
      const sag = (.10 + (inner ? .44 : .60)*(1-h))*(.85+.36*random());
      const sweep = extent*(random()-.5)*.68;
      const curl = random()*TAU;
      const winding = (inner ? .92 : 1.34) + .35*Math.sin(curl);
      const exposure = inner ? -.16+.41*random() : .68+.51*random();
      boughs.push({angle,extent,rootY,sag,sweep,curl,winding,originX,originZ,h,inner});
      const pockets = h>.9 ? 2 : 3 + Number(random()>.57);
      for (let k=0; k<pockets; k++) {
        const end = .49 + .49*(k+.4*random())/(pockets-.5);
        const start = Math.max(.035,end-.28-.27*random()-(k===0 ? .13 : 0));
        const side = (random()-.5)*extent*.41;
        const breadth = (.044 + .18*(1-h))*(.64+.82*random());
        const shiftY = (random()-.5)*(.04+.20*(1-h));
        const phase = random();
        const density = (compact ? 32 : 47)*(inner ? .83 : 1);
        const count = Math.round(density*(.40+.75*(1-h))*(.70+.66*random()));
        const hasTraveler = random()<(inner ? .045 : .31) && h<.96;
        let last = 0, furthest = -1;
        for (let i=0; i<count; i++) {
          const u = i===0 ? .98 : random();
          const reach = start+(end-start)*u;
          const azimuth = angle+winding*(1-reach)**1.2;
          const cx=Math.cos(azimuth), cz=Math.sin(azimuth);
          const plume = Math.sin(Math.PI*u);
          const offset = side*Math.sin(1.52*u) + sweep*Math.sin(reach*Math.PI)
            + breadth*(.15+.88*plume)*noise();
          const radiusAt = extent*reach + breadth*.46*noise();
          const x = originX + cx*radiusAt-cz*offset;
          const z = originZ + (cz*radiusAt+cx*offset)*.84;
          const y = THREE.MathUtils.clamp(rootY - sag*(.39*reach+.61*reach*reach) - .061*z
            + shiftY*u + .48*breadth*Math.sin(TAU*u+curl) + breadth*(.35+.73*plume)*noise(),
            FLOOR+.008, FLOOR+HEIGHT-.04);
          const seed = random();
          // The shadows are formed from soft grains. Isolated sharp grains
          // catch the light at the edge of the dust column.
          const tierRoll = random();
          const kind = tierRoll<(inner ? .65 : .52) ? 0 : tierRoll<(inner ? .998 : .985) ? 1 : 2;
          const traveller = hasTraveler && i===Math.floor(count*.35);
          const edge = THREE.MathUtils.clamp((inner ? .01 : .15)+.67*reach+.15*Math.abs(cx)+.25*(u-.4),0,1);
          const shine = exposure*(.45+.55*u)*(.60+.40*reach);
          stars.push([x,y,z,seed,traveller ? 2 : kind,edge,shine,
            cx,-sag/Math.max(.5,extent),cz*.84,phase,traveller ? 1 : 0]);
          if (u>furthest) { furthest=u; last=stars.length-1; }
          if (kind===2 && seed>.72 && edge>.54 && z>-.48)
            lights.push([x,y,z,edge,random()]);
        }
        const tip=stars[last];
        twigTips.push(tip.slice(0,3));
      }
    }
  }

  for (const bough of boughs) scatterFilaments(bough,stars,random,compact);

  // Loose, winding pockets inside the crown give the silver tips a blue shadow
  // to overlap. Their outer edges stop well before the tips of the main sprays.
  const mantleCount=compact ? 7200 : 10600;
  const midCoreCount=compact ? 1800 : 2750;
  for (let i=0; i<mantleCount+midCoreCount; i++) {
    const midCore=i>=mantleCount;
    const h=midCore ? .185+.52*(.65*random()+.35*random()) : random()**1.45;
    const lane=i%9, seed=random();
    const a=lane*TAU/9+4.3*h+.34*Math.sin(17*h+lane)+.62*noise();
    const envelope=(2.66*(1-h)**.89+.025);
    const radiusFraction=midCore ? .035+.53*Math.sqrt(random()) : .15+.80*Math.sqrt(random());
    const r=envelope*radiusFraction;
    const y=-2.96+6.62*h-.26*(1-h)*r/envelope+.09*Math.sin(a*2+14*h);
    const edge=.32+.45*r/envelope;
    stars.push([r*Math.cos(a),y,.83*r*Math.sin(a),seed,seed>(midCore ? .89 : .81) ? 1 : 0,edge,
      .70+.26*Math.cos(11*h-lane),-Math.sin(a),.29,Math.cos(a),lane/9,0]);
  }

  // The finest dust follows the terminal leader into the tree topper.
  for (let i=0; i<(compact ? 115 : 180); i++) {
    const h=i===0 ? 1 : random(), a=random()*TAU;
    const r=(.027+.15*(1-h))*Math.sqrt(random()*(1-h));
    stars.push([r*Math.cos(a), 2.88+.87*h, r*Math.sin(a),random(),i%5 ? 0 : 1,
      .43+.3*h,.44+.29*h,0,1,0,random(),0]);
  }
  return {stars, lights, twigTips};
}

// Most filaments follow the bough. Some peel off tangentially and blend into
// the neighbouring cloud before the other strands meet at their tip.
function scatterFilaments(b,stars,random,compact) {
  const strandCount=b.inner ? 2 : (compact ? 4 : 5);
  const phase=random();
  const start=.18+.17*random();
  const end=.83+.16*random();
  const width=(.04+.095*(1-b.h))*(b.inner ? .66 : 1);
  for (let strand=0; strand<strandCount; strand++) {
    const driftsAcross=!b.inner && (strand+Math.floor(phase*14))%3===0;
    const driftAngle=Math.cos(b.curl)>0 ? .47+.19*phase : -.43-.24*phase;
    const offset=(strand+.2*random())/strandCount-.5;
    const from=start+.15*random(), to=end-.08*random();
    const count=Math.ceil(12+b.extent*(compact ? 19 : 25)*(to-from));
    const roll=b.curl+.24*random();
    const split=.22+.50*random();
    const gap=.032+.045*random();
    for(let i=0; i<count; i++) {
      const u=(i+.35*random())/count;
      if((u>split && u<split+gap) || random()<.045) continue;
      const drift=driftsAcross ? THREE.MathUtils.smoothstep(u,.18,.96) : 0;
      const reach=THREE.MathUtils.lerp(from,to,u)-.12*drift;
      const theta=b.angle+b.winding*(1-reach)**1.2+driftAngle*drift;
      const cx=Math.cos(theta), cz=Math.sin(theta);
      const plume=Math.sin(Math.PI*u)**.73;
      const twist=roll+u*3.35;
      const span=width*(.24+.98*plume);
      const scatter=.014+width*1.07*drift;
      const lateral=b.sweep*Math.sin(reach*Math.PI)+span*(2.1*offset*Math.cos(twist)
        +.52*Math.sin(3.7*u+roll)) + (random()-.5)*scatter;
      const radius=b.extent*reach+span*.26*Math.cos(5.1*u+roll);
      const x=b.originX+cx*radius-cz*lateral;
      const z=b.originZ+(cz*radius+cx*lateral)*.84;
      const y=THREE.MathUtils.clamp(b.rootY-b.sag*(.39*reach+.61*reach*reach)-.061*z
        +span*(1.17*offset*Math.sin(twist)+.58*Math.sin(4.5*u+roll))
        +width*.61*drift*Math.sin(4.6*u+roll)+(random()-.5)*scatter*.86,
        FLOOR+.008, FLOOR+HEIGHT-.04);
      const fade=b.inner ? 0 : THREE.MathUtils.smoothstep(u,.67,1);
      const edge=(b.inner ? .23 : .42)+.37*reach+.09*Math.abs(cx)-.14*fade;
      const shine=(b.inner ? .27 : .54)+.34*plume+.18*Math.cos(twist+offset)
        -fade*(driftsAcross ? 1.05 : .43);
      const seed=random();
      const kind=drift>.38 && seed>.67 ? 0 : 3;
      stars.push([x,y,z,seed,kind,edge,shine,cx,-b.sag/Math.max(.5,b.extent),cz*.84,phase,0]);
    }
  }
}

// The same crest advances across the cloud and the points of dew on its edge.
const crestShader = /* glsl */ `
  float dewCrest(vec3 p) {
    if(uTime<${(WOOD_SET-.13).toFixed(4)} || uTime>${(CREST_END+.20).toFixed(4)}) return 0.;
    float height = clamp((p.y + 3.55) / 7.30, 0., 1.);
    float arrival = mix(${(WOOD_SET - .08).toFixed(4)}, ${CREST_END.toFixed(4)}, height);
    arrival += sin(height * 3.141593) * (.029*p.x + .014*p.z);
    float age = uTime - arrival;
    return smoothstep(-.025,.035,age) * (1.-smoothstep(.045,.178,age));
  }
`;

const stardustVertex = /* glsl */ `
  uniform float uTime, uProgress, uPixelRatio, uScreenHeight, uBurst, uBeat;
  attribute vec4 aRoute, aStar, aWisp;
  attribute vec3 aFlow;
  attribute float aTraveler;
  varying vec3 vColor;
  varying float vAlpha, vKind;
  ${crestShader}

  void main() {
    float age = (uProgress-aRoute.w)*${ROUTE_DURATION.toFixed(4)};
    if (age<=0.) {
      gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.;
      vColor=vec3(0.); vAlpha=0.; vKind=0.;
      return;
    }
    float seed=aStar.x, kind=aStar.y, edge=aStar.z;
    // 每颗粒子错开一点起跑时间，扩散与归位才会像一阵涟漪。
    float delay=.18*fract(seed*3.71+.23);
    float burst=clamp((uBurst-delay)/(1.-delay),0.,1.);
    vec3 tangent=normalize(aWisp.xyz);
    vec3 p=position;
    float grow=1., ignition=0.;
    if(age<1.12) {
      float distanceToBough=length(position-aRoute.xyz);
      grow=smoothstep(0.,.36+.19*min(1.6,distanceToBough)+.11*seed,age);
      float rem=1.-grow;
      vec3 p1=aRoute.xyz+aFlow*min(.24,distanceToBough*.18);
      vec3 p2=position-tangent*min(.37,distanceToBough*.32);
      p=rem*rem*rem*aRoute.xyz+3.*rem*rem*grow*p1+3.*rem*grow*grow*p2+grow*grow*grow*position;
      float elapsed=(age-.39)*4.7;
      ignition=exp(-elapsed*elapsed);
    }
    float phase=aWisp.w*6.283185;
    float wander=sin(uTime*(.72+.31*seed)+phase);
    p+=grow*(tangent*(aTraveler*.21*wander+.006*sin(phase+uTime*.67))
          +vec3(.004*cos(phase+uTime*.41),(.006+.024*aTraveler)*sin(phase+uTime*.83),0.));

    // 按住鼠标：星尘沿各自的散开方向向外扩散，松手后原路收回。
    if(burst>.0008) {
      float b1=fract(seed*13.731+.17)-.5;
      float b2=fract(seed*7.217+.43)-.5;
      float b3=fract(seed*3.913+.71)-.5;
      vec3 outward=normalize(p-vec3(0.,-.35,0.)+vec3(.0007));
      vec3 scatter=normalize(vec3(b1,b2*.82,b3)+vec3(.0001));
      vec3 away=normalize(outward*.60+scatter*.86);
      float reach=(1.05+2.55*abs(b1)+1.75*edge)*(.55+.72*seed);
      p+=away*burst*reach;
      p.y+=burst*(.34+.82*abs(b2));
      float spin=burst*(.20+.44*abs(b3));
      float cs=cos(spin), sn=sin(spin);
      p.xz=mat2(cs,sn,-sn,cs)*p.xz;
      p.xz*=1.+burst*(.08+.20*abs(b1));
    }

    // 跟着鼓点轻跳：只有一部分光点被点到，像音浪扫过树身，避免整屏一起提亮。
    float beatPick=step(.96,fract(seed*17.31));
    p.y += uBeat*grow*beatPick*(.09+.15*fract(seed*9.71));

    float depth=smoothstep(-1.82,1.87,position.z);
    float cloudShade=.27+.81*depth;
    float cluster=.5+.5*sin(phase*2.+position.y*1.3+position.x*.8);
    float flicker=.92+.08*sin(phase*3.+seed*7.+uTime*(.73+.67*seed));
    float bright=step(.5,kind);
    float fiber=step(2.5,kind);
    float gem=step(1.5,kind)*(1.-fiber);
    vec3 mist=mix(vec3(.079,.088,.171),vec3(.15,.205,.30),edge);
    vec3 clear=mix(vec3(.140,.185,.272),vec3(.39,.49,.60),seed*.60+.28*edge);
    vec3 jewel=mix(vec3(.80,1.02,1.19),vec3(1.15,1.06,.91),smoothstep(.87,.99,seed));
    float interference=.5+.5*sin(phase+position.y+dot(position,tangent)*2.9);
    vec3 silver=mix(vec3(.26,.37,.49),vec3(.49,.54,.66),depth*edge);
    silver=mix(silver,vec3(.36,.30,.57),.41*smoothstep(.68,.93,interference));
    vec3 color=mix(mix(mix(mist,clear,bright),jewel,gem),silver,fiber);
    // 掺入约 15% 暖金粒子，与香槟金令牌呼应，避免整棵偏冷白。
    float goldPick=smoothstep(.848,.958,fract(seed*7.31+.37))*(1.-.55*fiber);
    // 树冠与轮廓再补一层更淡的暖金，让边缘不是一片冷白
    float rimGold=smoothstep(.60,.93,edge)*smoothstep(.28,.82,grow)*.26*(1.-fiber);
    goldPick=min(1.,goldPick+rimGold);
    vec3 goldInk=mix(vec3(.41,.30,.14),vec3(1.02,.85,.56),.28+.72*edge);
    color=mix(color,goldInk*(.66+.34*aStar.w),goldPick*mix(.42,.78,bright));
    float breathing= .5+.5*cos(phase*2.+uTime*.82 - dot(position,tangent)*4.);
    float localLight=1.+bright*.34*pow(breathing,6.)+aTraveler*.48;
    float fiberLight=pow(.5+.5*cos(phase-uTime*1.25+dot(position,tangent)*5.),12.);
    color*=cloudShade*(.61+.36*cluster)*(.66+.46*aStar.w)*flicker*localLight;
    color*=1.+fiber*(.17+.68*fiberLight);
    color*=1.+burst*.55+uBeat*1.0*beatPick;
    color*=1.12;
    float crest=dewCrest(position)*smoothstep(.43,.85,edge)*(.33+.67*bright);
    color+=crest*mix(vec3(.44,.66,.88),vec3(.83,.71,.92),smoothstep(.72,.94,seed));
    color+=vec3(.16,.22,.34)*ignition*edge;
    vColor=mix(vec3(.15,.29,.44),color,grow);
    vAlpha=smoothstep(0.,.12,age)*mix(.42,.59+.26*seed,bright);
    vAlpha=mix(vAlpha,.90*grow,gem);
    vAlpha*=1.-.11*fiber;
    vAlpha*=1.-.12*burst;
    vKind=kind;

    // Use distinct optical profiles and keep a physical pixel footprint
    // on phones. The largest stars own a narrow core and a wider, dim halo.
    float px=mix(3.5+1.75*seed,2.42+1.85*seed,bright);
    px=mix(px,4.6+3.5*seed+.75*aTraveler,gem);
    px=mix(px,2.76+1.07*seed+.34*fiberLight,fiber);
    float viewScale=clamp(sqrt(uScreenHeight/(780.*uPixelRatio)),.87,1.29);
    vec4 view=modelViewMatrix*vec4(p,1.);
    float viewDepth=projectionMatrix[3][3]<.5 ? clamp(15./max(2.,-view.z),.70,1.40) : 1.;
    gl_PointSize=max(1.,px*uPixelRatio*viewScale*viewDepth*mix(.80,1.16,depth)*(.78+.22*grow+.21*crest)*(1.+burst*.28)*(1.+uBeat*.06*beatPick));
    gl_Position=projectionMatrix*view;
  }
`;
const stardustFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha, vKind;
  void main() {
    vec2 uv=gl_PointCoord*2.-1.;
    float r2=dot(uv,uv);
    if(r2>=1.) discard;
    float mist=exp(-3.05*r2)*.64;
    float clear=.84*exp(-5.9*r2)+.16*exp(-2.6*r2);
    float jewel=1.05*exp(-13.8*r2)+.31*exp(-3.9*r2);
    float profile=mix(mist,clear,step(.5,vKind));
    profile=mix(profile,jewel,step(1.5,vKind)*(1.-step(2.5,vKind)));
    gl_FragColor=vec4(vColor, profile*(1.-smoothstep(.64,1.,r2))*vAlpha);
  }
`;

function makeStardust(stars,uniforms) {
  const positions=[], origins=[], flows=[], styles=[], wisps=[], travelers=[];
  const routeSteps=1024;
  const routes=[0,4,8].map(lane => Array.from({length:routeSteps+1},(_,step) =>
    sampleRoute(lane,step/routeSteps,[0,0,0])));
  for (const [x,y,z,seed,kind,edge,shine,dx,dy,dz,phase,traveler] of stars) {
    const q=THREE.MathUtils.clamp(1-(y-FLOOR)/HEIGHT,0,1);
    const step=Math.round(q*routeSteps);
    let nearest=0, minDistance=Infinity;
    for (let lane=0; lane<routes.length; lane++) {
      const p=routes[lane][step];
      const distance=(x-p[0])**2+(y-p[1])**2+(z-p[2])**2;
      if (distance<minDistance) { nearest=lane; minDistance=distance; }
    }
    const route=routes[nearest];
    const before=route[Math.max(0,step-1)], after=route[Math.min(routeSteps,step+1)];
    const fx=after[0]-before[0], fy=after[1]-before[1], fz=after[2]-before[2];
    const norm=Math.hypot(fx,fy,fz)||1;
    positions.push(x,y,z);
    origins.push(...route[step],step/routeSteps);
    flows.push(fx/norm,fy/norm,fz/norm);
    styles.push(seed,kind,edge,shine);
    wisps.push(dx,dy,dz,phase); travelers.push(traveler);
  }
  const geometry = pointGeometry(positions, {
    aRoute: [origins, 4], aFlow: [flows, 3], aStar: [styles, 4],
    aWisp: [wisps, 4], aTraveler: [travelers, 1]
  });
  const material=glowMaterial({
    uniforms,vertexShader:stardustVertex,fragmentShader:stardustFragment,
    });
  return particleCloud(geometry, material, 3, 'Crown stardust');
}

function makeDew(lights,uniforms) {
  const positions=[], styles=[], timing=[], colors=[];
  const pearl=[1.09,1.04,.94];
  for(const [x,y,z,edge,seed] of lights) {
    const ht=(y-FLOOR)/HEIGHT;
    const close=Math.min(1,Math.max(0.18,0.52+z*0.3));
    const rare=seed>0.965;
    positions.push(x,y,z+0.018);
    styles.push(rare ? 8+11*edge : 1.4+2.4*seed, close*(rare ? .99 : .15+.26*seed),rare?1:0);
    timing.push(FLIGHT_END+(1-ht)*ROUTE_DURATION+.71+.13*seed,seed);
    colors.push(...(seed>.91 ? pearl : [.46,.59,.73]));
  }
  const geometry = pointGeometry(positions, {
    aStyle: [styles, 3], aTiming: [timing, 2], aColor: [colors, 3]
  });
  const material=glowMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime,uPixelRatio,uScreenHeight,uBurst,uBeat;
      attribute vec3 aStyle,aColor;
      attribute vec2 aTiming;
      varying float vIntensity,vRay;
      varying vec3 vColor;
      ${crestShader}
      void main() {
        float age=uTime-aTiming.x;
        float reveal=smoothstep(0.,.22,age);
        float elapsed=(age-.13)*6.;
        float ignite=exp(-elapsed*elapsed);
        float phase=aTiming.y*241.3+uTime*(0.72+0.34*aTiming.y);
        float scint=pow(0.5+0.5*cos(phase),8.0);
        vIntensity=aStyle.y*reveal*(0.77+0.26*ignite+scint*(0.22+0.42*aStyle.z));
        vRay=aStyle.z; vColor=aColor*(1.0+ignite*0.32)*1.10;
        float crest=dewCrest(position);
        vec3 dewTint=mix(vec3(.81,1.06,1.25),vec3(1.12,.96,1.18),smoothstep(.70,.93,aTiming.y));
        vColor=mix(vColor,dewTint,crest);
        vIntensity+=crest*aStyle.y*(.9+.8*aTiming.y);
        vec3 p=position;
        float delay=.18*fract(aTiming.y*5.71+.37);
        float burst=clamp((uBurst-delay)/(1.-delay),0.,1.);
        if(burst>.0008) {
          float b1=fract(aTiming.y*17.31+.11)-.5;
          float b2=fract(aTiming.y*9.73+.27)-.5;
          float b3=fract(aTiming.y*5.17+.41)-.5;
          vec3 outward=normalize(p-vec3(0.,-.35,0.)+vec3(.0007));
          vec3 away=normalize(outward*.60+normalize(vec3(b1,b2*.82,b3)+vec3(.0001))*.86);
          p+=away*burst*(1.15+3.1*abs(b1));
          p.y+=burst*(.36+.8*abs(b2));
          float spin=burst*(.18+.4*abs(b3));
          float cs=cos(spin), sn=sin(spin);
          p.xz=mat2(cs,sn,-sn,cs)*p.xz;
          vIntensity*=1.+burst*.7;
        }
        gl_PointSize=max(1.,aStyle.x*uPixelRatio*(1.+.36*crest)*(1.+burst*.34)*clamp(sqrt(uScreenHeight/(780.*uPixelRatio)),0.79,1.36));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying float vIntensity,vRay;
      varying vec3 vColor;
      void main() {
        vec2 p=(gl_PointCoord-0.5)*2.;
        float d2=dot(p,p);
        if(d2>1. || vIntensity<0.001) discard;
        vec2 k=abs(p);
        float mainGlint=exp(-d2*mix(5.,19.,vRay));
        float ray=max(exp(-k.x*34.-k.y*3.8),exp(-k.y*40.-k.x*4.3));
        float shape=mainGlint + vRay*(0.55*ray+0.06*exp(-d2*3.));
        gl_FragColor=vec4(vColor, min(shape*vIntensity,1.));
      }`,
  });
  return particleCloud(geometry,material, 4);
}

function createPine(scene) {
  const random=seededRandom(0x17e8ccaa);
  const {stars,lights,twigTips}=scatterCrown(random,window.innerWidth<700);
  const uniforms={uTime:{value:0},uProgress:{value:0},uPixelRatio:{value:1},uScreenHeight:{value:800},uBurst:{value:0},uBeat:{value:0}};
  const tree=makeStardust(stars,uniforms);
  const dew=makeDew(lights,uniforms);
  trackBufferHeight(tree, uniforms.uScreenHeight);
  scene.add(tree,dew);
  return {
    nearestTwig(x,y,z) {
      let closest=twigTips[0],distance=Infinity;
      for(const tip of twigTips) {
        const d=(tip[0]-x)**2+(tip[1]-y)**2+(tip[2]-z)**2;
        if(d<distance) { closest=tip; distance=d; }
      }
      return [...closest];
    },
    update(time,pixelRatio) {
      uniforms.uTime.value=time;
      uniforms.uPixelRatio.value=pixelRatio;
      uniforms.uBurst.value=holdLevel;
      uniforms.uBeat.value=beatLevel;
      uniforms.uProgress.value=routeProgress(time) + Math.max(0,time-ROUTE_END)/ROUTE_DURATION;
      tree.visible=time>=FLIGHT_END;
      dew.visible=time>=FLIGHT_END+0.68;
    },
  };
}

// 树干
const GROUND = -3.97;
const TRUNK_HEIGHT = 1.00;

// ───────────── 远景松林 ─────────────
// 主树之外再点几棵小松树，枝上挂暖灯与小圆球，随镜头转动有前后层次。
function createGrove(scene) {
  const random = seededRandom(0x2c9f13);
  // x, z, 高度, 树冠宽窄
  const trees = [
    [-6.6, -5.0, 3.9, 1.0], [-9.8, -7.6, 4.7, 1.06], [-12.4, -4.0, 3.0, .9],
    [6.4, -5.2, 4.1, 1.02], [9.9, -8.0, 4.9, 1.08], [12.6, -4.4, 3.2, .92],
    [-8.0, -11.8, 3.5, .96], [8.6, -12.2, 3.7, .98],
    [-4.9, -10.2, 3.4, .94], [4.9, -10.6, 3.6, .95],
    [-14.8, -6.6, 4.1, 1.04], [14.9, -7.0, 4.3, 1.06],
    [-16.6, -12.4, 5.0, 1.1], [16.8, -12.8, 5.2, 1.12]
  ];
  const base = -3.93;
  const positions = [], colors = [], sizes = [], seeds = [], kinds = [], delays = [];

  for (const [cx, cz, height, girth] of trees) {
    // 针叶按层铺：每层枝梢微微外张，层内收窄，远看就是一棵小松树
    const tiers = Math.round(height * 3.4);
    const needles = Math.round(height * 620);
    for (let i = 0; i < needles; i++) {
      const h = Math.pow(random(), .82);
      const tier = Math.floor(h * tiers);
      const inTier = h * tiers - tier;
      const ring = (1 - h) * height * .42 * girth * (.70 + .30 * (1 - inTier));
      const angle = random() * TAU + tier * .55 + cx;
      const r = ring * (.52 + .48 * Math.sqrt(random()));
      const tone = .62 + .38 * random();
      positions.push(
        cx + Math.cos(angle) * r,
        base + .05 + h * height + (random() - .5) * .05,
        cz + Math.sin(angle) * r * .82
      );
      // 冷青绿，顶梢略亮
      colors.push((.34 + .22 * h) * tone, (.52 + .26 * h) * tone, (.46 + .24 * h) * tone);
      sizes.push(1.5 + 1.3 * random() + .8 * h);
      seeds.push(random());
      kinds.push(0);
      delays.push(random() * .55);
    }
    // 装饰：绕树螺旋的暖灯与红蓝小圆球
    const beads = Math.round(height * 9);
    for (let i = 0; i < beads; i++) {
      const h = .1 + .82 * (i / beads) + .02 * random();
      const radius = (1 - h) * height * .405 * girth;
      const angle = i * 2.399 + cx * .8 + random() * .4;
      positions.push(cx + Math.cos(angle) * radius, base + .06 + h * height, cz + Math.sin(angle) * radius * .82);
      const pick = random();
      if (pick < .58) colors.push(1.22, .80, .34);        // 暖金
      else if (pick < .82) colors.push(1.10, .34, .34);   // 红球
      else colors.push(.42, .72, 1.15);                    // 冰蓝
      sizes.push(3.2 + random() * 3.2);
      seeds.push(random());
      kinds.push(1);
      delays.push(random() * .5);
    }
    // 树顶小星星
    positions.push(cx, base + .06 + height + .07, cz);
    colors.push(1.25, 1.06, .68);
    sizes.push(8.2);
    seeds.push(random());
    kinds.push(2);
    delays.push(0);
  }

  const geometry = pointGeometry(new Float32Array(positions), {
    aColor: [new Float32Array(colors), 3],
    aSize: [new Float32Array(sizes), 1],
    aSeed: [new Float32Array(seeds), 1],
    aKind: [new Float32Array(kinds), 1],
    aDelay: [new Float32Array(delays), 1]
  });
  const uniforms = {
    uTime: { value: 0 }, uScale: { value: 1 }, uBeat: { value: 0 }, uAppear: { value: 0 }
  };
  const material = glowMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime,uScale,uBeat,uAppear;
      attribute vec3 aColor;
      attribute float aSize,aSeed,aKind,aDelay;
      varying vec3 vColor;
      varying float vAlpha,vKind;
      void main() {
        float k=clamp((uAppear-aDelay*.55)/(1.-aDelay*.55),0.,1.);
        k=k*k*(3.-2.*k);
        vec3 p=position;
        // 树梢随鼓点轻轻一颤（只有部分光点参与，避免整片林地闪白）
        float pick=step(.9,fract(aSeed*29.1));
        p.y+=uBeat*pick*(.02+.05*fract(aSeed*7.31))*k;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float twinkle=.78+.22*sin(uTime*(.9+aSeed*1.4)+aSeed*47.);
        float size=aSize*twinkle*(1.+uBeat*.55*pick)*(1.+step(1.5,aKind)*.35);
        gl_PointSize=max(1.,size*uScale*clamp(14./max(3.,-mv.z),.55,1.9));
        vColor=aColor*(1.+uBeat*1.5*pick);
        vAlpha=k*mix(.55,.92,step(.5,aKind));
        vKind=aKind;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha,vKind;
      void main() {
        vec2 d=gl_PointCoord*2.-1.;
        float r2=dot(d,d);
        if(r2>1.) discard;
        float core=exp(-r2*5.2);
        float halo=exp(-r2*2.2)*.30;
        // 树顶大星补一小段十字光芒，亮度很低，只在中心附近出现
        float flare=step(1.5,vKind)*(1.-smoothstep(.015,.06,min(abs(d.x),abs(d.y))))*(1.-smoothstep(.30,.95,length(d)));
        gl_FragColor=vec4(vColor*(.72+.55*core+flare*.65), (core*.75+halo+flare*.55)*vAlpha);
      }`
  });
  const cloud = particleCloud(geometry, material, 12, 'Distant pines');
  scene.add(cloud);
  return {
    update(t, pixelRatio) {
      uniforms.uTime.value = t;
      uniforms.uScale.value = pixelRatio;
      uniforms.uBeat.value = beatLevel;
      uniforms.uAppear.value = Math.min(1, Math.max(0, (t - 9.9) / 2.4));
      cloud.visible = t > 9.4;
    }
  };
}

function makeWoodGrains(compact) {
  const random = seededRandom(37141);
  const count = compact ? 690 : 1120;
  const grains = [];
  const shadow = new THREE.Color('#512a22');
  const walnut = new THREE.Color('#925538');
  const copper = new THREE.Color('#c98553');
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const h = random();
    const seed = random();
    const seam = random() < .53;
    const angle = TAU * (Math.floor(23 * random()) + (seam ? .19 : 1) * random()) / 23;
    const grain = angle + .085 * Math.sin(h * 4.7 + angle * 2) + .014 * Math.sin(13*h + angle);
    const collar = Math.exp(-6.5*h);
    const rootLobe = (.5 + .5*Math.cos(5*grain)) ** 3;
    const crownShadow = THREE.MathUtils.smoothstep(h,.64,1);
    const radius = (.145 + .035*(1-h) + (.015+.030*rootLobe)*collar)
      * (.94 + .13*random()) * (1+.035*Math.cos(9*grain)) * (1-.35*crownShadow);
    const x = radius*Math.cos(grain);
    const z = .91*radius*Math.sin(grain);
    const y = GROUND+TRUNK_HEIGHT*h;
    const lightSide = .5+.5*Math.cos(grain-2.16);
    const ridge = .5+.5*Math.sin(angle*19+.37*Math.sin(h*8+angle));
    color.copy(shadow).lerp(walnut,.22+.56*lightSide+.12*ridge)
      .lerp(copper,(.08+.24*lightSide)*(seam ? .45+.5*ridge : .17*seed));
    color.multiplyScalar((.72+.42*random())*(1-.29*crownShadow));
    // Loosely staggered grains leave different places at the inner ends of the
    // bottom sprays. They reach the root collar a few grains at a time.
    const touch = WOOD_TOUCH+.58*(.56*h+.44*random());
    const flightDuration = .42+.34*random();
    const departure = Math.max(WOOD_START,touch-flightDuration);
    const streamAngle = TAU*random();
    const streamRadius = .17+.29*random();
    const from = [
      streamRadius*Math.cos(streamAngle),
      -2.61+.41*random(),
      .18+.48*streamRadius*Math.sin(streamAngle)
    ];
    const scatter = .02+.045*random();
    const scatterAngle = TAU*random();
    const pointSize = (.0115+.009*random())*(seam ? 1.05 : .88);
    grains.push({x,y,z,from,h,seed,seam,departure,touch,pointSize,
      scatterX: scatter * Math.cos(scatterAngle), scatterY: scatter * Math.sin(scatterAngle),
      color:[color.r,color.g,color.b]});
  }

  // The outer ridges catch the light; the back wall shows through their gaps.
  grains.sort((a,b) => a.z-b.z);
  const positions=[], source=[], detail=[], spread=[], colors=[];
  for (const g of grains) {
    positions.push(g.x,g.y,g.z);
    source.push(...g.from);
    detail.push(g.departure,g.touch,g.h,g.seed);
    spread.push(g.scatterX,g.scatterY,g.pointSize,g.seam ? 1 : 0);
    colors.push(...g.color);
  }
  return pointGeometry(positions, {
    aSource: [source, 3], aDetail: [detail, 4], aSpread: [spread, 4], aColor: [colors, 3]
  });
}

function createTrunk(scene) {
  const uniforms = {uTime:{value:0}, uDpr:{value:1}, uHeight:{value:800}};
  const material = new THREE.ShaderMaterial({
    uniforms, transparent:true, depthTest:false, depthWrite:false,
    vertexShader: /* glsl */ `
      uniform float uTime,uDpr,uHeight;
      attribute vec3 aSource,aColor;
      attribute vec4 aDetail,aSpread;
      varying vec3 vColor;
      varying float vAlpha,vStretch;

      void main() {
        float birth=aDetail.x, touch=aDetail.y, height=aDetail.z, seed=aDetail.w;
        float phase=seed*6.283185;
        float elapsed=clamp((uTime-birth)/(touch-birth),0.,1.);
        // Narrow the short curtain as the grains fall from the lower branches.
        float u=elapsed*(.51+.49*elapsed);
        float orbital=atan(position.z,position.x)+.31*seed;
        float reach=length(position.xz)*(.87+.23*seed);
        vec3 foot=vec3(reach*cos(orbital),${GROUND}+.010*seed,reach*sin(orbital));
        vec3 p=mix(aSource,foot,u);
        float drift=sin(3.141593*u);
        p.xz+=drift*vec2(aSpread.x+.035*sin(phase+2.*u),aSpread.y);
        // Each arriving grain rolls around the root collar then climbs its own
        // bark seam. The upper sections take longer to reach their full height.
        float seat=${WOOD_TOUCH.toFixed(4)}+.46+height*(${(WOOD_SET-WOOD_TOUCH).toFixed(4)}-.46);
        float grow=smoothstep(touch,seat,uTime);
        vec3 up=mix(foot,position,grow);
        float rake=sin(3.141593*grow)*(.008+.025*height);
        up.xz+=rake*vec2(cos(orbital+grow*1.5),sin(orbital+grow*1.5));
        p=mix(p,up,step(touch,uTime));
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        float scale=.5*uHeight*projectionMatrix[1][1]/max(.01,-view.z);
        float pulse=sin(phase*5.7+uTime*(1.15+.7*seed));
        float ember=smoothstep(.86,.99,seed)*(.45+.55*pow(max(0.,pulse),5.));
        vec3 stream=mix(vec3(.28,.082,.035),vec3(.71,.26,.097),seed);
        stream+=vec3(1.38,.79,.37)*ember;
        float cooling=smoothstep(.30,.96,grow);
        vColor=mix(stream,aColor*(.90+.34*ember),cooling);
        float fade=smoothstep(birth,birth+.105,uTime);
        vAlpha=fade*mix(.16+.46*seed*seed+.30*ember,.61+.23*aSpread.w,cooling);
        vAlpha*=1.-.46*cooling*smoothstep(.78+.12*seed,1.,height);
        vStretch=mix(.90,1.12+.24*aSpread.w,cooling);
        gl_PointSize=clamp(scale*aSpread.z*(1.+.23*cooling+.55*ember),
          (1.10+.38*ember)*uDpr,3.3*uDpr);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha,vStretch;
      void main() {
        vec2 p=gl_PointCoord*2.-1.;
        p.x*=max(1.,vStretch);
        p.y/=min(1.,vStretch);
        float coverage=1.-smoothstep(.13,1.,dot(p,p));
        if(coverage*vAlpha<.012) discard;
        gl_FragColor=vec4(vColor,coverage*vAlpha);
      }`
  });
  const grains = particleCloud(makeWoodGrains(window.innerWidth < 700), material, 2);
  trackBufferHeight(grains, uniforms.uHeight);
  scene.add(grains);
  return {
    update(time,dpr) {
      grains.visible = time >= WOOD_START;
      uniforms.uTime.value = time;
      uniforms.uDpr.value = dpr;
    }
  };
}

// 极光
// Each sheet follows the same folds as its grains. Vertical columns shear
// with altitude and curl back in depth at the turns of the lower rim.
const curtainField = /* glsl */ `
  uniform float uTime, uRadius;
  uniform vec3 uOrigin;
  varying vec3 vTint;
  varying float vLight;

  void curtain(vec3 uvw, vec2 drift, out vec3 world, out float light, out vec3 tint) {
    float s = uvw.x, h = uvw.y, sheet = uvw.z;
    float t = max(0.,uTime-${STAR_IMPACT.toFixed(3)});
    float k = sheet*2.17;
    float wind = .54*sin(.23*s + k - .27*t) + .19*sin(.61*s - k + .48*t);
    float bend = .66*s + k + .24*sin(.32*s-k) + wind*.29;
    float x = s + (1.32 + .30*sheet)*sin(bend) + .28*sin(1.43*bend+.14*t);
    float z = -10.7 - 4.35*sheet + 2.7*cos(bend) + .70*sin(.24*s+k+.12*t);
    float root = 1.90 + .42*sheet + .76*sin(.42*s+.8*k + .22*wind)
               + .35*cos(.87*s+.7*k+.29*wind);
    float lengthY = 3.65 + 1.24*sin(.35*s + .7*k) + .72*cos(1.18*bend);
    float lean = .15 + .30*sin(.34*s+k) + .26*cos(.66*s-.5*k);
    world = vec3(x + h*lengthY*lean + h*h*.32*sin(bend-.17*t),
                 root + h*lengthY, z + h*(.63*wind+.65*cos(bend)));
    world.xz += drift*.065*(.18+h);

    float waveDistance = min(33.7, length(vec2(x,z)-uOrigin.xz));
    float lit = smoothstep(waveDistance-1.1,waveDistance+1.9,uRadius);
    float fold = pow(.5+.5*cos(bend+2.56),2.);
    float arc = .54+.46*sin(.35*s-.31*t+k+1.8);
    float taper = 1.-smoothstep(23.,28.,abs(s));
    light = lit*taper*(.56+.44*arc)*(.64+.40*fold)*(1.-.17*sheet);

    vec3 jade = vec3(.095,.71,.37);
    vec3 blue = vec3(.068,.44,.73);
    vec3 amethyst = vec3(.34,.14,.57);
    float cool = clamp(.14+.22*sheet+.30*sin(.28*s+k+.16*t)+.18*h,0.,1.);
    float veil = smoothstep(.55,.97,.43+.27*sin(.40*s-.9*k)+.26*sheet+.28*h);
    tint = mix(mix(jade,blue,cool),amethyst,veil*.85);
    tint += vec3(.11,.10,.075)*(1.-smoothstep(.01,.23,h))*fold;
  }
`;

function makeAuroraGrains(uniforms, compact) {
  const random = seededRandom(0x84c91a7b);
  const positions = [], seeds = [];
  const rayCounts = compact ? [1150,810,670] : [1620,1240,900];
  for (let sheet = 0; sheet < rayCounts.length; sheet++) {
    const rays = rayCounts[sheet];
    for (let i=0; i<rays; i++) {
      const u = 2*(i+random())/rays-1;
      const s = 28*(.61*u+.39*u*u*u);
      const height = .37+.63*random();
      const intensity = .45+.55*random();
      const count = 8 + Math.floor(14*random()*intensity);
      for (let j=0; j<count; j++) {
        const h = (j===0 ? .047*random() : Math.pow(random(),1.29))*height;
        const x = s+(random()-.5)*(.021+.044*h);
        positions.push(x,h,sheet);
        seeds.push(random(),random(),intensity,height);
      }
    }
  }
  const geometry = pointGeometry(positions, {grain: [seeds, 4]});
  const material = glowMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      ${curtainField}
      uniform float uDpr;
      attribute vec4 grain;
      varying float vSpark;
      void main() {
        float t=uTime-${STAR_IMPACT.toFixed(3)};
        float h=position.y;
        float oscillation=sin(t*.92 + grain.x*37.);
        vec3 p=position;
        p.y += (.003+.012*h)*oscillation;
        vec3 world;
        curtain(p,vec2(grain.x,grain.y)-.5,world,vLight,vTint);
        float vertical=pow(max(.001,1.-h/grain.w),.66);
        float shimmer=.68+.32*pow(.5+.5*sin(.87*t+grain.y*44.),3.);
        vSpark=smoothstep(.93,1.,grain.y);
        vLight*=vertical*grain.z*shimmer*(.42+.42*(1.-h)+.45*vSpark);
        vTint*=1.15+.8*vSpark;
        vec4 view=modelViewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*view;
        float nearView=clamp(39./max(1.,-view.z),.73,1.23);
        gl_PointSize=uDpr*nearView*(1.1+1.02*grain.x+2.4*vSpark);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTint;
      varying float vLight,vSpark;
      void main() {
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        if(r>1.) discard;
        float profile=(.71*exp(-3.4*r)+.29*exp(-8.7*r))*(1.-smoothstep(.60,1.,r));
        gl_FragColor=vec4(vTint,vLight*profile);
      }`
  });
  return particleCloud(geometry,material, -7, 'Aurora particles');
}

function makeVeils(uniforms) {
  const columns=360, rows=8;
  const positions=[],indices=[];
  for (let sheet=0; sheet<3; sheet++) {
    const start=positions.length/3;
    for(let i=0;i<=columns;i++) {
      const s=-28+56*i/columns;
      for(let j=0;j<=rows;j++) {
        positions.push(s,j/rows,sheet);
        if(i<columns && j<rows) {
          const a=start+i*(rows+1)+j, b=a+rows+1;
          indices.push(a,b,a+1,a+1,b,b+1);
        }
      }
    }
  }
  const geometry = pointGeometry(positions);
  geometry.setIndex(indices);
  const material=glowMaterial({
    uniforms,
    side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader: /* glsl */ `
      ${curtainField}
      varying vec3 vCurtain;
      void main(){
        vec3 world;
        curtain(position,vec2(0.),world,vLight,vTint);
        vCurtain=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vTint,vCurtain;
      varying float vLight;
      void main() {
        float s=vCurtain.x,h=vCurtain.y,k=vCurtain.z;
        float rayPhase=s + .11*sin(s*3.4-k+.21*uTime)+.037*sin(8.1*s+k-.24*uTime);
        float fine=pow(.5+.5*cos(26.*rayPhase),4.);
        float broad=.5+.5*sin(3.39*s+k+.32*sin(.19*uTime+2.7*s));
        float top=.53+.25*broad+.13*sin(6.27*rayPhase);
        float taper=1.-smoothstep(top-.23,top+.16,h);
        float rise=smoothstep(0.,.037,h);
        float plume=rise*exp(-2.9*h)*taper*(.016+.061*broad+.070*fine);
        float seam=exp(-60.*abs(h-.036))*(.043+.031*broad);
        gl_FragColor=vec4(vTint,vLight*(plume+seam));
      }`
  });
  const veil=new THREE.Mesh(geometry,material);
  veil.name='Aurora veil'; veil.frustumCulled=false; veil.renderOrder=-8;
  return veil;
}

function createAurora(scene, rig) {
  const uniforms={uTime:{value:0},uRadius:{value:0},uDpr:{value:1},
    uOrigin:{value:new THREE.Vector3(...STAR_POSITION)}};
  const group=new THREE.Group();
  group.add(makeVeils(uniforms),makeAuroraGrains(uniforms,window.innerWidth<700));
  (rig||scene).add(group);
  return {update(t,pixelRatio) {
    group.visible=t>=STAR_IMPACT;
    uniforms.uTime.value=t;
    uniforms.uDpr.value=pixelRatio;
    uniforms.uRadius.value=skyWaveRadius(t);
  }};
}

// 落雪
// 复用 christmas-tree-fusion 的雪景思路：三层粒子全在 GPU 上算位置（下落＋横摆＋回绕），
// 远景细雪、中景雪花、近景大瓣各一层；形状在片元里直接画，不依赖贴图。
function createSnowfall(scene) {
  const group=new THREE.Group();
  group.name='Snowfall';
  group.position.y=2.2;
  scene.add(group);
  const random=seededRandom(0x5eed5);
  const span=(a,b)=>a+(b-a)*random();
  const layers=[
    {count:2100,size:[1.5,3.2],fall:[.16,.38],sway:[.22,.72],crystal:.04,alpha:.52,blur:0,
      box:[126,54,82],z:-46,order:-3},
    {count:2400,size:[1.7,3.4],fall:[.32,.68],sway:[.18,.6],crystal:.10,alpha:.72,blur:0,
      box:[110,48,70],z:-34,order:-2},
    {count:1700,size:[2.0,4.6],fall:[.8,1.6],sway:[.35,1.0],crystal:.46,alpha:.88,blur:0,
      box:[54,36,38],z:-7,order:4},
    {count:620,size:[3.4,7.0],fall:[1.6,2.7],sway:[.6,1.5],crystal:.34,alpha:.46,blur:.45,
      box:[30,26,14],z:7,order:22}
  ];
  const materials=[];
  const points=[];
  for(const L of layers){
    const n=L.count;
    const seed=new Float32Array(n*3);
    const param=new Float32Array(n*4);
    for(let i=0;i<n;i++){
      seed.set([random(),random(),random()],i*3);
      const crystal=random()<L.crystal?1:0;
      param.set([span(...L.size)*(crystal?2.3:1),span(...L.fall),span(...L.sway),crystal],i*4);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
    geometry.setAttribute('aSeed',new THREE.BufferAttribute(seed,3));
    geometry.setAttribute('aParam',new THREE.BufferAttribute(param,4));
    const uniforms={
      uTime:{value:0},uBox:{value:new THREE.Vector3(...L.box)},uPixelRatio:{value:1},
      uSizeScale:{value:1},uLayerAlpha:{value:L.alpha},uBlur:{value:L.blur}
    };
    const material=new THREE.ShaderMaterial({
      uniforms,
      transparent:true,depthWrite:false,blending:THREE.NormalBlending,
      vertexShader:`
        attribute vec3 aSeed;
        attribute vec4 aParam;
        uniform float uTime,uPixelRatio,uSizeScale,uLayerAlpha,uBlur;
        uniform vec3 uBox;
        varying float vAlpha,vKind,vRot,vBlur;
        void main(){
          float t=uTime;
          vec3 p;
          p.y=mod(aSeed.y*uBox.y-t*aParam.y,uBox.y)-uBox.y*.5;
          p.x=(aSeed.x-.5)*uBox.x+sin(t*.35*aParam.z+aSeed.y*40.)*aParam.z+t*.04*aParam.y;
          p.x=mod(p.x+uBox.x*.5,uBox.x)-uBox.x*.5;
          p.z=(aSeed.z-.5)*uBox.z+cos(t*.28*aParam.z+aSeed.x*33.)*aParam.z*.6;
          vec4 mv=modelViewMatrix*vec4(p,1.);
          float edge=smoothstep(0.,.07,1.-abs(p.y/uBox.y*2.));
          float nearFade=smoothstep(1.6,5.2,-mv.z);
          vAlpha=uLayerAlpha*edge*nearFade*(.64+.36*sin(t*1.3+aSeed.x*50.));
          vKind=aParam.w;
          vRot=t*(.2+aSeed.x*.5)*(aSeed.z-.5)*2.+aSeed.y*6.283;
          vBlur=uBlur;
          gl_PointSize=clamp(aParam.x*uSizeScale*uPixelRatio*(40./-mv.z),1.,74.*uPixelRatio);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        varying float vAlpha,vKind,vRot,vBlur;
        // 六角冰晶：每条主臂按 r0 处斜生一对 60° 侧枝，越往外越细
        float sideBranch(float x,float y,float r0,float len,float w0){
          float d=(x-r0)*.8660254-y*.5;
          float along=(x-r0)*.5+y*.8660254;
          float k=clamp(along/len,0.,1.);
          float w=mix(w0,w0*.32,k);
          float line=1.-smoothstep(w*.28,w,abs(d));
          return line*step(0.,along)*step(along,len);
        }
        void main(){
          vec2 uv=gl_PointCoord*2.-1.;
          float c=cos(vRot),s=sin(vRot);
          uv=vec2(c*uv.x-s*uv.y,s*uv.x+c*uv.y);
          float r=length(uv);
          if(r>1.) discard;

          // 圆片：柔和扩散 + 亮心
          float soft=exp(-r*r*(7.2-3.2*vBlur));
          float spark=exp(-r*r*30.);
          float roundFlake=soft*.84+spark*.34;

          // 六角冰晶：主臂 + 三对侧枝 + 中心薄片 + 臂尖亮点
          float period=1.0471976;
          float ang=atan(uv.y,uv.x);
          float a=mod(ang+period*.5,period)-period*.5;
          float x=r*cos(a);
          float y=abs(r*sin(a));
          float dArm=r*abs(sin(a));
          float wArm=mix(.086,.030,r);
          float crystal=1.-smoothstep(wArm*.30,wArm,dArm);
          crystal=max(crystal,sideBranch(x,y,.34,.28,.023));
          crystal=max(crystal,sideBranch(x,y,.56,.24,.019));
          crystal=max(crystal,sideBranch(x,y,.74,.15,.015));
          crystal=max(crystal,(1.-smoothstep(.09,.19,r))*.52);
          crystal=max(crystal,1.-smoothstep(.010,.032,length(vec2(x-.90,y))));
          crystal*=1.-smoothstep(.87,1.,r);
          crystal=clamp(crystal*1.30,0.,1.);

          float shape=mix(roundFlake,crystal,step(.5,vKind));
          vec3 col=mix(vec3(.94,.975,1.),vec3(1.,.945,.86),vBlur*.6);
          col+=vec3(.30,.36,.40)*spark*step(.5,vKind);
          gl_FragColor=vec4(col,shape*vAlpha);
        }`
    });
    const cloud=new THREE.Points(geometry,material);
    cloud.position.z=L.z;
    cloud.renderOrder=L.order;
    cloud.frustumCulled=false;
    group.add(cloud);
    materials.push(material);
    points.push(cloud);
  }
  return { offset: 0, update(t,pixelRatio) {
    // 窄屏上同样的世界尺度会显得雪花偏大，这里收一点
    const scale=canvas.clientWidth<700?.76:1;
    // offset 让雪花在开场等待时也能继续飘，不受时间轴定位影响
    const snowTime = t + this.offset;
    for(const m of materials){
      m.uniforms.uTime.value=snowTime;
      m.uniforms.uPixelRatio.value=pixelRatio;
      m.uniforms.uSizeScale.value=scale;
    }
  } };
}

// 风雪
const wake = STAR_IMPACT + 1.42;
// Horizontal coordinates run from the main tree to each edge. Elevation is
// measured upwards from its foot. The last column is the local snow supply.
const banks = [
  {
    depth: -4.6, light: 1, breadth: .044, fraction: .59,
    knots: [[-1.38,.072,.32],[-1.04,.125,.73],[-.79,.170,1.0],
      [-.63,.171,.87],[-.46,.131,.31],[-.29,.106,.66],
      [-.14,.049,.36],[.015,.015,.16],[.24,-.010,.015]]
  },
  {
    depth: -8.1, light: .77, breadth: .029, fraction: .41,
    knots: [[.02,.161,.012],[.26,.154,.22],[.46,.169,.55],
      [.64,.211,.91],[.82,.242,.88],[.99,.247,.34],[1.29,.270,.58]]
  }
];

function trace(knots,t) {
  const k=Math.min(t*(knots.length-1),knots.length-1.00001);
  const i=Math.floor(k), f=k-i;
  const a=knots[Math.max(0,i-1)],b=knots[i],c=knots[i+1],d=knots[Math.min(i+2,knots.length-1)];
  return b.map((v,j)=>.5*((2*v)+(-a[j]+c[j])*f
    +(2*a[j]-5*v+4*c[j]-d[j])*f*f+(-a[j]+3*v-3*c[j]+d[j])*f*f*f));
}

function makeSnowGrains(width,height,viewHeight,focusX,focusY) {
  const random=seededRandom(0x26e9ab71);
  const positions=[], grains=[], currents=[];
  const aspect=width/height, root=-focusX/viewHeight;
  const left=aspect*.5+root,right=aspect*.5-root;
  const base=.5+(focusY+3.97)/viewHeight;
  const riseScale=THREE.MathUtils.clamp(base/.94,.61,1.10);
  const budget=THREE.MathUtils.clamp(3600+width*2.0,4300,8200);
  const noise=Array.from({length:128},random);
  function texture(x) {
    const i=Math.floor(x),t=x-i;
    return THREE.MathUtils.lerp(noise[i%128],noise[(i+1)%128],t*t*(3-2*t));
  }
  for(const [index,bank] of banks.entries()){
    for(let i=0;i<Math.ceil(budget*bank.fraction);i++) {
      const t=random(), [r,elevation,gather]=trace(bank.knots,t);
      const exposure=texture(3.7+t*10.7+index*27);
      const broken=texture(1.3+t*65.3+index*48);
      const supply=Math.max(.01,gather)*(.63+.37*exposure);
      if(random()>Math.min(.99,supply*1.35+.06*broken)) continue;
      const u=root+r*(r<0?left:right);
      const next=trace(bank.knots,Math.min(t+.003,1));
      const slope=(next[1]-elevation)/Math.max(.0001,(next[0]-r)*(r<0?left:right));
      const ridgeGrain=(texture(t*29+index*34)-.5)*.0036
        +(texture(t*95+index*21)-.5)*.0011;
      const z=bank.depth+.72*r+1.30*(exposure-.5);
      const field=viewHeight-z*.353;
      const choice=random();
      const airborne=choice>.86, ledge=choice<.28;
      const broadness=bank.breadth*(.40+.64*supply)*(.66+.50*exposure);
      let down;
      if(airborne) {
        down=-(.003+.025*random()**1.65)*(.55+exposure);
      } else if(ledge) {
        down=(random()-.43)*(.0019+.0019*broken);
      } else {
        // The long tail is on the lee face. Only short exposed sections of
        // the crest hold tightly packed frost; most of the slope stays dark.
        down=broadness*(random()**1.9-.065);
      }
      const sideways=airborne ? (.002+.021*random()) : down*(.50+.72*exposure);
      const screenY=base-elevation*riseScale+ridgeGrain+down;
      positions.push(focusX+.03*z+(u+sideways)*field,
        focusY+.07*z+(.5-screenY)*field,z);
      const fragment=ledge ? (.58+.42*broken) : .72+.25*broken;
      const intensity=bank.light*fragment*(airborne?.39:ledge?.98:.76)
        *(.48+.50*supply)*(.56+.70*random());
      const start=wake+.54*index+.70*Math.abs(r)+.34*random();
      grains.push(random(),intensity,start,airborne?1:0);
      const run=(.008+.017*random())*field;
      currents.push(run,run*THREE.MathUtils.clamp(slope*riseScale,-.65,.48),
        random(),random());
    }
  }
  return pointGeometry(positions, {grain: [grains, 4], current: [currents, 4]});
}

function createSpindrift(scene) {
  const uniforms={uTime:{value:0},uDpr:{value:1},uSize:{value:1}};
  const powder=particleCloud(new THREE.BufferGeometry(), glowMaterial({
    uniforms,
    vertexShader:`
      uniform float uTime,uDpr,uSize;
      attribute vec4 grain,current;
      varying float power;
      varying vec3 tint;
      void main() {
        float cycle=fract(current.z+max(0.,uTime-grain.z)*(.084+.043*current.w));
        float loft=sin(3.14159265*cycle);
        vec3 p=position;
        p.x+=grain.w*(cycle-.45)*current.x;
        p.y+=grain.w*((cycle-.45)*current.y+loft*current.x*.11);
        float reveal=smoothstep(grain.z,grain.z+1.54,uTime);
        float sparkle=.86+.14*sin(.72*uTime+grain.x*33.);
        power=grain.y*reveal*sparkle*mix(1.,loft*loft,grain.w);
        tint=mix(vec3(.17,.29,.31),vec3(.63,.76,.79),grain.x*grain.x);
        gl_PointSize=max(1.,uDpr*uSize*(.95+1.01*grain.x+.16*grain.w));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float power;
      varying vec3 tint;
      void main() {
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        if(d>=1.) discard;
        gl_FragColor=vec4(tint,power*(1.-smoothstep(.035,.98,d)));
      }`
  }), -4.1, 'Wind-carved spindrift');
  powder.visible=false;
  scene.add(powder);
  let layout='';
  return {
    resize(width,height,viewHeight,focusX,focusY) {
      const key=[width,height,viewHeight,focusX,focusY].join(',');
      if(layout===key)return;
      layout=key;
      powder.geometry.dispose();
      powder.geometry=makeSnowGrains(width,height,viewHeight,focusX,focusY);
      uniforms.uSize.value=THREE.MathUtils.clamp(Math.sqrt(height/740),.85,1.3);
    },
    update(t,dpr) {
      powder.visible=t>=wake;
      uniforms.uTime.value=t;
      uniforms.uDpr.value=dpr;
    }
  };
}

// 冲顶与五角星
const ASCENT = 1.47;
const OUTER_RADIUS = .40;
const ECHO_LAG = .19;

function makeSkyWave(time,dpr,bufferHeight) {
  const rand = seededRandom(0x6ad711);
  const nodes=[], grains=[];
  const counts=window.innerWidth<700 ? [1360,620,370] : [2280,970,550];
  for (let shell=0;shell<counts.length;shell++) {
    for (let i=0;i<counts[shell];i++) {
      const angle=2*Math.PI*(i+rand())/counts[shell];
      const loose=rand()<.24;
      // Most grains travel on a thin front. The slower ones trail inside it.
      const drift=loose ? -.006-.032*rand()**1.7 : .005*(rand()+rand()-1);
      nodes.push(Math.cos(angle),angle,Math.sin(angle));
      grains.push(shell,drift,(rand()+rand()-1)*(loose?1:.28),rand());
    }
  }
  const geometry = pointGeometry(nodes, {aWave: [grains, 4]});
  const radii={value:new THREE.Vector3()};
  const material=glowMaterial({
    uniforms:{uTime:time,uDpr:dpr,uBufferHeight:bufferHeight,uRadii:radii,
      uSummit:{value:new THREE.Vector3(...STAR_POSITION)}},
    depthTest: true,
    vertexShader: /* glsl */ `
      uniform float uTime,uDpr,uBufferHeight;
      uniform vec3 uRadii,uSummit;
      attribute vec4 aWave;
      varying vec3 vTint;
      varying float vAlpha;
      void main() {
        float shell=aWave.x, a=position.y, seed=aWave.w;
        float r=shell<.5 ? uRadii.x : shell<1.5 ? uRadii.y : uRadii.z;
        float age=uTime-${STAR_IMPACT.toFixed(4)}-${ECHO_LAG.toFixed(4)}*shell;
        float nearSide=.5+.5*position.z;
        float uneven=.009*sin(3.*a+.7*age)+.005*sin(7.*a-shell*1.2);
        vec2 offset=position.xz*r*(1.+uneven+aWave.y);
        // The far side recedes into the valley sky. Projection and distance
        // give it a different width and brightness from the approaching arc.
        vec3 world=uSummit+vec3(offset.x, .19*offset.y+.035*offset.x, offset.y);
        world.y+=.055*r+.0018*r*r + min(.22,r*.019)*aWave.z;
        vec4 view=modelViewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*view;
        float front=smoothstep(.02,.14,age)*(1.-smoothstep(${(HALO_DURATION*.68).toFixed(4)},${HALO_DURATION.toFixed(4)},age));
        float shoals=.48+.29*cos(a*5.+.8*shell-.28*age)+.23*sin(a*11.+1.4*shell+.45*age);
        float broken=smoothstep(.15,.61,shoals);
        float density=mix(.16,.93,broken);
        float twinkle=.80+.20*sin(seed*29.+age*2.6);
        float depthFade=smoothstep(2.4,8.,-view.z);
        vAlpha=front*depthFade*density*(.50+.43*nearSide)*twinkle*(1.-.23*shell);
        vTint=shell<.5 ? mix(vec3(.33,.70,.85),vec3(.83,1.12,1.21),seed*seed)
          : shell<1.5 ? vec3(.21,.62,.68) : vec3(.39,.31,.66);
        float pixelScale=.5*uBufferHeight*projectionMatrix[1][1]/max(.1,-view.z);
        float size=(.010+.011*nearSide+.009*seed)*(1.+.035*min(18.,r))*(1.-.11*shell);
        gl_PointSize=clamp(pixelScale*size,.98*uDpr,3.7*uDpr);
        if(vAlpha<.002) gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTint;
      varying float vAlpha;
      void main() {
        vec2 p=2.*gl_PointCoord-1.;
        float d=dot(p,p);
        if(d>=1.) discard;
        gl_FragColor=vec4(vTint,vAlpha*(1.-smoothstep(.05,1.,d)));
      }`
  });
  const points=particleCloud(geometry,material, 1, 'Sky wave');
  points.visible=false;
  return {points,update(t) {
    points.visible=t>STAR_IMPACT && t<STAR_IMPACT+HALO_DURATION+2*ECHO_LAG;
    if (points.visible) radii.value.set(skyWaveRadius(t),skyWaveRadius(t-ECHO_LAG),skyWaveRadius(t-2*ECHO_LAG));
  }};
}

function summitGrains() {
  const positions = [], motion = [], grain = [];
  const rand = seededRandom(0x51a93d);
  const corners = Array.from({length:10}, (_,i) => {
    const angle = Math.PI/2 - i*Math.PI/5;
    const r = i%2 ? .171 : OUTER_RADIUS;
    return [r*Math.cos(angle),r*Math.sin(angle)];
  });

  // Ten triangular facets meet at a raised centre. Their differing exposure
  // preserves all five points even when the star occupies a small screen area.
  const compact = window.innerWidth < 700;
  const counts = compact ? [390,145,355] : [600,215,515];
  for (let band=0; band<counts.length; band++) {
    for (let i=0; i<counts[band]; i++) {
      const facet = i%10;
      const a = corners[facet], b = corners[(facet+1)%10];
      let along = rand(), reach = Math.sqrt(rand());
      if (band === 1) {
        along = facet%2 ? .99 : .01;
        reach = .10 + .88*rand();
      } else if (band === 2) {
        // The thin outer rim gives the interior dust a readable silhouette.
        reach = .976 + .024*rand();
        if (i<10) { reach = 1; along = 0; }
      }
      const x = reach*THREE.MathUtils.lerp(a[0],b[0],along);
      const y = reach*THREE.MathUtils.lerp(a[1],b[1],along);
      positions.push(x,y,.068*(1-reach));
      const seed = rand();
      const lag = rand()**.8;
      motion.push(lag,rand()*6.2831853,Math.sqrt(rand()),rand());
      const cut = (.5+.5*Math.cos(facet*.628+1.25)) * (facet%2 ? .68 : 1.);
      grain.push(band,cut,seed,.74+.61*rand());
    }
  }
  positions.push(0,0,.07);
  motion.push(0,0,0,.5);
  grain.push(3,1,1,1);
  return pointGeometry(positions, {aMotion: [motion, 4], aGrain: [grain, 4]});
}

function createSummit(scene) {
  const time={value:0}, dpr={value:1}, bufferHeight={value:800}, accent={value:0};
  const material = new THREE.ShaderMaterial({
    uniforms:{uTime:time,uDpr:dpr,uBufferHeight:bufferHeight,uAccent:accent,
      uSummit:{value:new THREE.Vector3(...STAR_POSITION)}},
    transparent:true,depthTest:false,depthWrite:false,
    vertexShader: /* glsl */ `
      uniform float uTime,uDpr,uBufferHeight,uAccent;
      uniform vec3 uSummit;
      attribute vec4 aMotion,aGrain;
      varying vec3 vColor;
      varying float vAlpha,vHalo;

      void main(){
        const float impact = ${STAR_IMPACT.toFixed(4)};
        float lag=aMotion.x, phase=aMotion.y, scatter=aMotion.z, variation=aMotion.w;
        float band=aGrain.x, facet=aGrain.y, seed=aGrain.z;
        float leave=impact-${ASCENT.toFixed(4)}+.47*lag+.035*variation;
        float touch=impact+.30*lag;
        float travel=clamp((uTime-leave)/(touch-leave),0.,1.);
        float climb=travel*(.36+.64*travel);
        float tight=1.-smoothstep(.64,1.,climb);
        float arc=climb*5.8+1.06;
        vec3 p = uSummit;
        p.y=mix(-1.95+.51*variation,uSummit.y,climb);
        p.x+=(.60*sin(arc)-.20)*(1.-climb);
        p.z+=(1.13+.26*cos(arc))*(1.-climb);
        float twist=phase+climb*(2.9+.6*variation);
        float spread=(.31-.14*travel)*scatter*tight;
        p+=spread*vec3(cos(twist),.50*sin(twist+variation),sin(twist));
        float radius=length(position.xy);
        float fold=smoothstep(touch,touch+.25+.13*radius/.40,uTime);
        // 星形随鼓点轻轻呼吸：以星心为中心放大，树顶的光点也跟着亮一下。
        // 星形随鼓点轻轻呼吸，并额外带一点与音乐无关的慢脉动。
        float starPulse=1.+.46*uAccent+.05*sin(uTime*.85);
        // 星形始终朝向相机，视角转到任何方向都还是完整的五角星。
        vec3 camRight=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 camUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        p+=(camRight*position.x+camUp*position.y)*fold*starPulse;

        float ignition=exp(-5.9*max(0.,uTime-impact))*smoothstep(impact-.045,impact+.025,uTime);
        float catchLight=pow(.5+.5*sin(uTime*(.8+.43*seed)+phase),10.);
        float leading=1.-smoothstep(.015,.22,lag);
        vec3 flying=mix(vec3(.20,.29,.28),vec3(.91,1.01,1.03),seed);
        flying+=leading*vec3(.81,1.01,1.12)+catchLight*vec3(.29,.36,.38);
        float rim=step(1.5,band);
        vec3 metal=mix(vec3(.38,.39,.35),vec3(1.34,1.29,1.09),facet);
        metal*=.72+.39*seed;
        metal+=rim*vec3(.37,.43,.49)+catchLight*vec3(.26,.31,.36);
        vColor=mix(flying,metal,fold)+vec3(.62,.84,1.02)*ignition;
        vColor*=1.+.22*uAccent;
        float mist=.23+.43*seed+.22*leading;
        float edgeLight=mix(.38+.30*facet,.76+.20*seed,step(.5,band));
        vAlpha=smoothstep(leave,leave+.13,uTime)*mix(mist,edgeLight,fold);
        vHalo=0.;
        bool beacon=band>2.5;
        if (beacon) {
          p=uSummit;
          vColor=vec3(1.78,2.30,2.78)*(1.+.5*uAccent);
          vAlpha=(.70*ignition+.065*smoothstep(impact,impact+.30,uTime))*(1.+.35*uAccent);
          vHalo=1.;
        }
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        float pixels=.5*uBufferHeight*projectionMatrix[1][1]/max(.01,-view.z);
        float worldSize=mix(.012+leading*.014,.010+.006*rim,fold)*aGrain.w*(1.+.10*uAccent);
        gl_PointSize=clamp(worldSize*pixels,1.03*uDpr,4.1*uDpr);
        if (beacon) gl_PointSize=clamp((.27+ignition*.52)*(1.+.2*uAccent)*pixels,4.*uDpr,88.*uDpr);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha,vHalo;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r2=dot(p,p);
        if(r2>=1.) discard;
        float profile=1.-smoothstep(.06,1.,r2);
        if(vHalo>.5){
          // 顶星多吃一圈极淡的光环，让星芒边缘更精致。
          profile=mix(profile,exp(-4.2*r2)*(1.-smoothstep(.65,1.,r2)),vHalo);
          profile=min(1.,profile+exp(-pow((r2-.58)/.16,2.))*.14*vHalo);
        }
        gl_FragColor=vec4(vColor,profile*vAlpha);
      }`
  });
  const cloud=particleCloud(summitGrains(),material, 7, 'Summit star');
  const wave=makeSkyWave(time,dpr,bufferHeight);
  cloud.visible=false;
  trackBufferHeight(cloud, bufferHeight);
  scene.add(cloud,wave.points);
  return {update(t,pixelRatio,accentLevel){
    cloud.visible=t>=STAR_IMPACT-ASCENT;
    wave.update(t);
    time.value=t;
    dpr.value=pixelRatio;
    accent.value=accentLevel||0;
  }};
}

// 山脊与夜空
// The skyline is drawn as two cut-paper silhouettes. A few broken strokes
// follow the lit side of a ridge; the entire foreground stays in shadow.
function mountainLayer(scene, wave, peaks, z, front) {
  const crest=[], face=[], edges=[];
  for (let i=0;i<peaks.length-1;i++) {
    const [x0,y0]=peaks[i], [x1,y1]=peaks[i+1];
    const steps=Math.ceil((x1-x0)*5);
    for (let j=0;j<steps;j++) {
      const u=j/steps, x=THREE.MathUtils.lerp(x0,x1,u);
      const rough=.08*Math.sin(3.7*x+z)+.047*Math.sin(7.25*x)+.016*Math.cos(15*x);
      crest.push([x,THREE.MathUtils.lerp(y0,y1,u)+rough*Math.sin(Math.PI*u),z]);
    }
    if (i%3===1) {
      // Two short pencil marks describe a single shoulder of the mountain.
      const k=Math.min(1.08,(x1-x0)*.26);
      const slope=(y1-y0)/(x1-x0);
      edges.push(x0+.11,y0+.11*slope-.02,z+.012,x0+k,y0+k*slope-.14,z+.012);
      edges.push(x0+k*1.12,y0+k*1.12*slope-.16,z+.012,x0+k*1.49,y0+k*1.49*slope-.25,z+.012);
    }
  }
  crest.push([...peaks[peaks.length-1],z]);
  const indices=[];
  for (let i=0;i<crest.length;i++) {
    const [x,y,depth]=crest[i];
    face.push(x,y,depth,x,-32,depth);
    if (i) {const k=i*2; indices.push(k-2,k-1,k,k,k-1,k+1);}
    if (!front && i>0 && Math.sin(x*.86)+Math.cos(x*.49+1.3)>.72)
      edges.push(...crest[i-1],...crest[i]);
  }
  function material(ink) {
    return new THREE.ShaderMaterial({
      uniforms:{uRadius:wave,uInk:{value:new THREE.Vector3(...ink)}},
      transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`
        varying vec2 ground;
        void main(){ground=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader:`
        uniform float uRadius;
        uniform vec3 uInk;
        varying vec2 ground;
        void main(){
          float lit=smoothstep(-1.6,2.6,uRadius-length(ground-vec2(0.,${STAR_POSITION[2]})));
          gl_FragColor=vec4(uInk,lit);
        }
      `
    });
  }
  const geometry = pointGeometry(face);
  geometry.setIndex(indices);
  const body=new THREE.Mesh(geometry,material(front?[.0020,.0031,.0078]:[.0040,.0070,.0145]));
  body.renderOrder=front?-5.5:-5.9;
  const outline = pointGeometry(edges);
  const pencil=new THREE.LineSegments(outline,material(front?[.012,.017,.027]:[.015,.024,.042]));
  pencil.renderOrder=body.renderOrder+.08;
  scene.add(body,pencil);
  return [body,pencil];
}

function createStage(scene, rig) {
  const time={value:0};
  const wave={value:0};
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:{uRadius:wave},
    depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 sky;
      void main(){sky=uv;gl_Position=vec4(position.xy, .999, 1.);}
    `,
    fragmentShader:`
      uniform float uRadius;
      varying vec2 sky;
      void main(){
        vec2 v=(sky-vec2(.49,.49))*vec2(1.4,1.);
        float pool=exp(-dot(v,v)*3.4);
        vec3 prelude=mix(vec3(.0030,.0040,.0076),vec3(.0076,.010,.018),pool);
        float wake=smoothstep(3.,23.,uRadius);
        float dusk=exp(-pow(abs(sky.y-.52)*3.8,2.));
        vec3 midnight=mix(vec3(.0025,.0041,.010),vec3(.0065,.013,.030),sky.y);
        midnight+=vec3(.0048,.011,.016)*dusk;
        gl_FragColor=vec4(mix(prelude,midnight,wake),1.);
      }
    `
  }));
  backdrop.frustumCulled=false; backdrop.renderOrder=-20;
  scene.add(backdrop);
  const ridges=[
    ...mountainLayer(rig,wave,[[-53,.0],[-31,1.1],[-25,.25],[-18,2.2],[-14,1.05],
      [-10.4,2.73],[-8.8,1.83],[-7.15,2.10],[-4.7,.91],[-1.6,.46],[1.1,1.08],
      [3.9,1.87],[5.25,2.27],[6.4,1.75],[9.8,2.54],[14.7,1.21],[22,1.9],[32,.66],[53,1.1]],-14.5,false),
    ...mountainLayer(rig,wave,[[-53,-1.12],[-31,-.52],[-22,-.9],[-16,.13],[-11.0,.74],
      [-7.2,.08],[-5.2,.21],[-3.3,-.40],[-.6,-.84],[3,-.21],[5.1,-.37],[8.7,.49],
      [12,1.0],[17,.21],[23,.62],[31,-.41],[53,-.66]],-9.4,true)
  ];

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 24), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: time },
    vertexShader: `
      varying vec2 surface;
      void main() {
        surface = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 surface;
      uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(82.3,22.7)))*4375.73); }
      void main(){
        vec2 p = surface;
        float pool = exp(-dot(p,p*vec2(.18,.35)));
        float grain = hash(floor(p*139.));
        float contact = exp(-dot(p,p*vec2(2.6,4.)));
        float glints = pow(grain,28.)*smoothstep(.1,.8,pool);
        vec3 c = vec3(.016,.030,.023) + pool * vec3(.020,.036,.024);
        c += vec3(.035,.029,.015) * glints * (.5+.5*grain);
        float landed = smoothstep(${(WOOD_TOUCH-.16).toFixed(2)},${(WOOD_TOUCH+.23).toFixed(2)},uTime);
        float cooling = 1.-.70*smoothstep(${WOOD_SET.toFixed(2)},${(WOOD_SET+.86).toFixed(2)},uTime);
        vec2 litGround = p-vec2(-.11,-.11);
        float woodLight = exp(-dot(litGround,litGround*vec2(3.4,6.6)));
        c += vec3(.114,.044,.016)*woodLight*landed*cooling*(.54+.62*grain);
        c *= 1.-.81*contact;
        float sceneLight=smoothstep(${STAR_IMPACT.toFixed(2)},${(STAR_IMPACT+1.8).toFixed(2)},uTime);
        gl_FragColor=vec4(c,pool*.49*smoothstep(7.1,10.1,uTime)*(1.-.62*sceneLight));
      }`
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.98;
  floor.renderOrder = -3;
  rig.add(floor);

  // Different depths make the motes shift against one another during the tracking shot.
  const count = 1300;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const random = seededRandom(21701);
  for (let i = 0; i < count; i++) {
    positions.set([(random() - .5) * 24, (random() - .5) * 17, -9 + random() * 10], i * 3);
    phases[i] = random();
  }
  const geometry = pointGeometry(positions, {phase: [phases, 1]});
  const ratio = { value: 1 };
  const motes = new THREE.Points(geometry, glowMaterial({
    uniforms: { uTime: time, uRatio: ratio },
    vertexShader: `
      uniform float uTime,uRatio;
      attribute float phase;
      varying float intensity;
      varying vec3 tint;
      void main() {
        vec3 p = position;
        p.xy += vec2(.13*sin(.19*uTime + phase*40.), .18*sin(.13*uTime + position.x));
        intensity = (.16 + .28*phase) * (.75+.25*sin(uTime*.8+phase*48.));
        tint = mix(vec3(.23,.32,.27),vec3(.64,.53,.33),smoothstep(.84,1.,phase));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
        gl_PointSize = (1.3 + 4.*pow(phase, 8.))*uRatio;
      }`,
    fragmentShader: `
      varying float intensity;
      varying vec3 tint;
      void main() {
        vec2 p = 2.*gl_PointCoord-1.;
        float dotLight = max(0.,exp(-dot(p,p)*3.)-.05);
        gl_FragColor = vec4(tint,intensity*dotLight);
      }`,
    depthTest: true
  }));
  motes.renderOrder = -1;
  rig.add(motes);
  return { update(t, pixelRatio) {
    wave.value=skyWaveRadius(t);
    for(const ridge of ridges) ridge.visible=t>=STAR_IMPACT;
    time.value = t;
    ratio.value = pixelRatio;
  } };
}

// 印刷字形采样
const MESSAGE = 'Merry Christmas';
const TYPE_SIZE = 168;
const AVENIR = {
  font: `500 ${TYPE_SIZE}px "Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", Arial, sans-serif`,
  tracking: '3px',
  stroke: .45,
  density: 1060
};
const DIDOT = {
  font: `400 ${TYPE_SIZE}px Didot, "Bodoni MT", "Bodoni 72", Georgia, serif`,
  tracking: '2px',
  stroke: 1.25,
  density: 1080
};

const NAME_FACE = '"Ma Shan Zheng", "STKaiti", "KaiTi", serif';
const NAME_FONT = {
  font: `400 ${TYPE_SIZE}px ${NAME_FACE}`,
  tracking: '3px',
  stroke: .8,
  density: 3000
};

function sampleLettering(face = 'avenir', text = MESSAGE, override = null) {
  const type = override || (face === 'didot' ? DIDOT : AVENIR);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = type.font;
  ctx.letterSpacing = type.tracking;
  const metrics = ctx.measureText(text);
  const left = metrics.actualBoundingBoxLeft ?? TYPE_SIZE * .22;
  const right = metrics.actualBoundingBoxRight ?? metrics.width + TYPE_SIZE * .22;
  const ascent = metrics.actualBoundingBoxAscent ?? TYPE_SIZE;
  const descent = metrics.actualBoundingBoxDescent ?? TYPE_SIZE * .45;
  const padding = 8;
  canvas.width = Math.ceil(left + right) + 2 * padding;
  canvas.height = Math.ceil(ascent + descent) + 2 * padding;
  ctx.font = type.font;
  ctx.letterSpacing = type.tracking;
  ctx.fillStyle = ctx.strokeStyle = 'white';
  ctx.lineWidth = type.stroke;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, padding + left, padding + ascent);
  ctx.fillText(text, padding + left, padding + ascent);

  const { width, height } = canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const cutoff = 24;
  let xMin = width, xMax = -1, yMin = height, yMax = -1, area = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = pixels[(y * width + x) * 4 + 3];
      if (alpha < cutoff) continue;
      xMin = Math.min(xMin, x);
      xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y);
      yMax = Math.max(yMax, y);
      area += alpha / 255;
    }
  }
  if (!area) return { positions: new Float32Array(), aspect: 6 };

  const inkWidth = xMax - xMin + 1;
  const inkHeight = yMax - yMin + 1;
  const cell = Math.max(2, Math.round(Math.sqrt(area / type.density)));
  const random = seededRandom(0x6e6f656c);
  const points = [];

  // A cell grazed by a hairline or serif still contributes a point.
  // Within each cell, reservoir sampling places it on ink with probability
  // proportional to coverage, giving the thick downstrokes a natural grain.
  for (let top = yMin; top <= yMax; top += cell) {
    const bottom = Math.min(top + cell, yMax + 1);
    for (let leftEdge = xMin; leftEdge <= xMax; leftEdge += cell) {
      const rightEdge = Math.min(leftEdge + cell, xMax + 1);
      let weight = 0, px = 0, py = 0;
      for (let y = top; y < bottom; y++) {
        for (let x = leftEdge; x < rightEdge; x++) {
          const alpha = pixels[(y * width + x) * 4 + 3];
          if (alpha < cutoff) continue;
          weight += alpha;
          if (random() * weight < alpha) {
            px = x;
            py = y;
          }
        }
      }
      if (weight > 0) {
        points.push((px + .5 - xMin) / inkWidth, (py + .5 - yMin) / inkHeight);
      }
    }
  }
  return { positions: new Float32Array(points), aspect: inkWidth / inkHeight };
}

// 手写字形采样
// Each letter starts with the pen position, then groups of six coordinates
// describe cubic Béziers. Lowercase entry and exit strokes meet at y = 46.
const glyphs = {
  M: { advance: 64, strokes: [
    [-7, 38, -17, 35, -4, 17, 8, 14, 24, 8, 12, 38, 4, 54,
      13, 38, 30, 5, 36, 6, 41, 7, 31, 42, 29, 51,
      40, 35, 56, 7, 62, 7, 68, 8, 48, 45, 51, 51, 53, 57, 62, 49, 64, 46]
  ] },
  e: { advance: 21, strokes: [
    [0, 46, 8, 44, 18, 32, 12, 31, 5, 28, -2, 46, 3, 51, 7, 56, 16, 51, 21, 46]
  ] },
  r: { advance: 20, strokes: [
    [0, 46, 4, 40, 7, 31, 7, 29, 6, 36, 10, 37, 14, 34,
      11, 40, 6, 48, 8, 51, 10, 55, 17, 49, 20, 46]
  ] },
  y: { advance: 32, strokes: [
    [0, 46, 5, 38, 9, 31, 11, 31, 9, 34, 2, 48, 6, 51,
      11, 56, 22, 36, 25, 31, 23, 42, 12, 70, 4, 75,
      -2, 79, -6, 72, 2, 65, 12, 55, 26, 51, 32, 46]
  ] },
  C: { advance: 49, strokes: [
    [40, 21, 51, 8, 45, 2, 32, 6, 12, 11, -4, 36, 1, 48,
      6, 63, 32, 54, 42, 41]
  ] },
  h: { advance: 27, strokes: [
    [0, 46, 9, 39, 25, 15, 21, 9, 16, 4, 5, 41, 2, 53,
      9, 42, 19, 28, 22, 32, 24, 36, 13, 47, 16, 51, 18, 55, 25, 48, 27, 46]
  ] },
  i: { advance: 14, strokes: [
    [0, 46, 5, 39, 8, 32, 9, 32, 8, 35, 1, 47, 3, 51, 5, 54, 12, 48, 14, 46],
    [12, 23, 12, 22, 13, 20.6, 13.7, 20]
  ] },
  s: { advance: 20, strokes: [
    [0, 46, 5, 40, 10, 32, 11, 28, 9, 35, 17, 42, 11, 49,
      7, 55, 0, 54, 1, 49, 4, 54, 14, 52, 20, 46]
  ] },
  t: { advance: 20, strokes: [
    [0, 46, 8, 38, 16, 20, 19, 15, 16, 22, 4, 47, 7, 51, 9, 56, 18, 48, 20, 46],
    [3, 30, 10, 29, 16, 29, 24, 28]
  ] },
  m: { advance: 43, strokes: [
    [0, 46, 4, 39, 10, 29, 12, 31, 13, 33, 6, 46, 4, 52,
      11, 41, 22, 27, 24, 32, 25, 35, 17, 48, 16, 52,
      23, 42, 33, 28, 36, 32, 39, 37, 27, 48, 31, 51, 34, 54, 40, 48, 43, 46]
  ] },
  a: { advance: 26, strokes: [
    [0, 46, 5, 40, 15, 26, 20, 34, 16, 26, 5, 30, 2, 43,
      -2, 61, 14, 49, 21, 31, 19, 37, 12, 49, 16, 52, 18, 54, 24, 48, 26, 46]
  ] },
};

function traceStroke(coords, offset) {
  const samples = [];
  let length = 0;
  function add(x, y) {
    x += offset + .22 * (52 - y);
    const last = samples.at(-1);
    if (last) length += Math.hypot(x - last.x, y - last.y);
    samples.push({ x, y, length });
  }

  add(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 6) {
    const [x0, y0, x1, y1, x2, y2, x3, y3] = coords.slice(i - 2, i + 6);
    for (let j = 1; j <= 20; j++) {
      const t = j / 20;
      const s = 1 - t;
      add(s*s*s*x0 + 3*s*s*t*x1 + 3*s*t*t*x2 + t*t*t*x3,
          s*s*s*y0 + 3*s*s*t*y1 + 3*s*t*t*y2 + t*t*t*y3);
    }
  }
  return samples;
}

function sampleHandLettering() {
  let cursor = 0;
  const random = seededRandom(0x61acc9);
  const points = [];
  for (const letter of 'Merry Christmas') {
    if (letter === ' ') {
      cursor += 19;
      continue;
    }
    const { advance, strokes } = glyphs[letter];
    for (const stroke of strokes) {
      const samples = traceStroke(stroke, cursor);
      let next = .24 + .48 * random();
      for (let j = 1; j < samples.length; j++) {
        const a = samples[j - 1];
        const b = samples[j];
        const ds = b.length - a.length;
        while (next <= b.length && ds > 0) {
          const t = (next - a.length) / ds;
          const ty = (b.y - a.y) / ds;
          const tx = (b.x - a.x) / ds;
          // A light nib opens on the downstroke; fine rising links stay single.
          const pressure = Math.max(0, ty);
          const spread = (random() - .5) * (.53 + 1.42 * pressure);
          points.push(a.x + (b.x - a.x) * t - ty * spread,
                      a.y + (b.y - a.y) * t + tx * spread);
          next += (1.72 + 1.08 * random()) / (1 + .19 * pressure);
        }
      }
    }
    cursor += advance;
  }
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    left = Math.min(left, points[i]);
    right = Math.max(right, points[i]);
    top = Math.min(top, points[i+1]);
    bottom = Math.max(bottom, points[i+1]);
  }
  const width = right - left, height = bottom - top;
  for (let i = 0; i < points.length; i += 2) {
    points[i] = (points[i] - left) / width;
    points[i+1] = (points[i+1] - top) / height;
  }
  return { positions: Float32Array.from(points), aspect: width / height };
}

// 题字粒子
const FIRST_GRAIN = STAR_IMPACT + 2.35;

// Three sections of the gold garland shed their grains in turn. On a phone
// the message sits below the tree, so the sources move to its lower branches.
const sideSources = [.215, .239, .482];
const lowerSources = [.755, .900, .966];

function makeLetters(targets, handwritten, delay = 0) {
  const anchorCount = targets.length / 2;
  const count = anchorCount + Math.floor(anchorCount * .16);
  const glyphs = new Float32Array(count * 2);
  const branches = new Float32Array(count * 3);
  const lowerBranches = new Float32Array(count * 3);
  const timing = new Float32Array(count * 4);
  const sparkle = new Float32Array(count * 4);
  const random = seededRandom(0x62656c6c);

  for (let i = 0; i < count; i++) {
    const isDust = i >= anchorCount;
    const anchor = isDust ? Math.floor(random() * anchorCount) : i;
    const x = targets[2*anchor];
    glyphs.set([x, targets[2*anchor + 1]], 2*i);
    const stream = Math.floor(3*random());
    const drift = (random()-.5)*.022;
    const lane = 1 + 4*stream;
    branches.set(sampleRoute(lane, sideSources[stream]+drift), 3*i);
    lowerBranches.set(sampleRoute(lane, lowerSources[stream]+drift), 3*i);
    const strokeProgress = handwritten ? .35*x + .65*anchor/(anchorCount-1) : x;
    const departure = FIRST_GRAIN + delay + 2.03*strokeProgress + .26*random();
    const duration = .83 + .20*x + .28*random();
    timing.set([departure, duration, stream, random()], 4*i);
    sparkle.set([random(), random(), random(), Number(isDust)], 4*i);
  }
  return pointGeometry(branches, {
    lowerBranch: [lowerBranches, 3], glyph: [glyphs, 2], event: [timing, 4],
    sparkle: [sparkle, 4]
  });
}

function makeNightPocket(uniforms, opts = {}) {
  const alpha = opts.alpha ?? .93;
  const feather = opts.feather ?? .25;
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      uniform vec2 uViewport;
      uniform vec4 uBounds;
      varying vec2 vLocal, vHalfSize;
      varying float vFeather;
      void main() {
        vec2 center = uBounds.xy + .5*uBounds.zw;
        vHalfSize = .5*uBounds.zw + vec2(4., 6.);
        vFeather = clamp(uBounds.z*${feather.toFixed(2)}, 50., ${(feather * 464).toFixed(0)}.);
        vLocal = position.xy * vec2(1.,-1.) * (vHalfSize + vFeather);
        vec2 screen = (center + vLocal) / uViewport;
        gl_Position = vec4((screen*2.-1.)*vec2(1.,-1.), 0., 1.);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vLocal, vHalfSize;
      varying float vFeather;
      void main() {
        vec2 radius = vHalfSize + vec2(vFeather*.86,vFeather);
        vec2 d = vLocal/radius;
        float shade = 1.-smoothstep(.50,1.,length(d));
        float fade = smoothstep(${(FIRST_GRAIN-1.85).toFixed(2)},${FIRST_GRAIN.toFixed(2)},uTime);
        gl_FragColor = vec4(.00045,.00058,.0011,shade*fade*${alpha.toFixed(2)});
      }`
  });
  const pocket = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  pocket.name = 'Night behind lettering';
  pocket.frustumCulled = false;
  // It dims the scenery and falling motes behind the words, below the main tree.
  pocket.renderOrder = -.5;
  return pocket;
}

function createLettering(scene, face, text = MESSAGE, opts = {}) {
  const handwritten = !opts.font && face !== 'avenir' && face !== 'didot';
  const shape = handwritten ? sampleHandLettering() : sampleLettering(face, text, opts.font || null);
  const geometry = makeLetters(shape.positions, handwritten, opts.delay || 0);
  const uniforms = {
    uTime: {value: 0}, uDpr: {value: 1}, uBelow: {value: 0}, uGrainSize: {value: 1},
    uBoost: {value: opts.boost || 1},
    uViewport: {value: new THREE.Vector2(1,1)}, uBounds: {value: new THREE.Vector4()},
  };
  const material = new THREE.ShaderMaterial({
    // Intersecting grains keep their own brightness inside heavy downstrokes.
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      uniform float uTime, uDpr, uBelow, uGrainSize, uBoost;
      uniform vec2 uViewport;
      uniform vec4 uBounds;
      attribute vec3 lowerBranch;
      attribute vec4 sparkle;
      attribute vec2 glyph;
      attribute vec4 event;
      varying vec3 tint;
      varying float intensity;

      void main() {
        float age = uTime - event.x;
        if (age < 0.) {
          gl_Position = vec4(2.,2.,2.,1.);
          gl_PointSize = 1.;
          intensity = 0.; tint = vec3(0.);
          return;
        }
        float travel = clamp(age/event.y,0.,1.);
        float p = travel*travel*(3.-2.*travel);
        float airborne = sin(3.14159265*p);
        vec3 branch = mix(position, lowerBranch, uBelow);
        vec4 origin = projectionMatrix * modelViewMatrix * vec4(branch, 1.);
        vec2 source = (origin.xy/origin.w * vec2(.5,-.5) + .5) * uViewport;
        vec2 target = uBounds.xy + glyph*uBounds.zw;

        vec2 route = target-source;
        vec2 along = normalize(route+vec2(.001,.001));
        vec2 across = vec2(along.y,-along.x);
        float bend = clamp(length(route)*.27,22.,92.);
        float phase = event.w*6.2831853;
        float channel = event.z-1.;
        vec2 pen = mix(source,target,p);
        // A shared arc holds a stream together; independent curls loosen its
        // middle and die away just as the particles reach the letter strokes.
        float arc = (.72+.24*channel)*(1.-1.43*p) + channel*.20;
        float curl = sin(p*8.+phase)*(.035+.10*sparkle.z);
        pen += across * bend * airborne * (arc+curl);
        pen += along * airborne * (sparkle.x-.5)*bend*.19;

        // Most grains hold the pen stroke. A second, lighter set breathes
        // away from it, so the word stays legible throughout the drift.
        float dust = sparkle.w;
        float settle = smoothstep(.70,1.,p);
        float clock = max(0.,age-event.y);
        float driftCycle = .5-.5*cos(clock*(.48+.35*sparkle.y)+phase);
        vec2 direction = vec2(cos(phase),sin(phase));
        vec2 grainDrift = vec2(sin(clock*.67+phase),cos(clock*.53+phase));
        grainDrift *= .14+.27*sparkle.y;
        grainDrift += dust*(direction*(1.5+4.0*driftCycle)
                      + vec2(1.7,-3.6)*driftCycle*driftCycle);
        pen += settle * uGrainSize * grainDrift;
        gl_Position = vec4((pen/uViewport*2.-1.)*vec2(1.,-1.),0.,1.);

        float rare = smoothstep(.84,.99,sparkle.z);
        float twinkle = pow(.5+.5*sin(uTime*(1.12+sparkle.x)+phase*4.),6.);
        float landing = exp(-pow((age-event.y)*8.,2.));
        tint = mix(vec3(.80,.49,.25),vec3(1.20,1.09,.87),.30+.70*sparkle.y);
        tint *= .83+.27*sparkle.x+rare*(.33+.85*twinkle)+.23*landing;
        float glimmer = .58+.26*sparkle.y+.16*twinkle;
        intensity = smoothstep(0.,.16,age) * mix(.72,glimmer,settle);
        intensity *= mix(1.,.68-.25*driftCycle,dust*settle);
        float nib = (1.15+1.02*sparkle.x)*(1.+rare*.32*twinkle);
        intensity *= uBoost;
        float diameter = mix(1.3+.62*sparkle.z, uGrainSize*nib,p);
        gl_PointSize = max(1.,diameter*uDpr);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float intensity;
      void main() {
        vec2 p = gl_PointCoord*2.-1.;
        float d = dot(p,p);
        if (d >= 1.) discard;
        float core = 1.-smoothstep(.075,.96,d);
        gl_FragColor = vec4(tint, core*intensity);
      }`,
  });
  const lettering = particleCloud(geometry, material, opts.order || 8);
  lettering.visible = false;
  const pocketCfg = opts.pocket;
  const nightPocket = pocketCfg === false ? null : makeNightPocket(uniforms, pocketCfg || {});
  if (nightPocket) {
    if (pocketCfg && pocketCfg.order != null) nightPocket.renderOrder = pocketCfg.order;
    scene.add(nightPocket);
  }
  scene.add(lettering);

  return {
    resize(width,height,box) {
      const textWidth = Math.min(box.width, box.height*shape.aspect);
      const textHeight = textWidth/shape.aspect;
      uniforms.uViewport.value.set(width,height);
      uniforms.uBounds.value.set(box.x + (box.width-textWidth)/2, box.y + (box.height-textHeight)/2,
        textWidth, textHeight);
      uniforms.uBelow.value = width < 700 ? 1 : 0;
      uniforms.uGrainSize.value = THREE.MathUtils.clamp(textWidth/305,.84,1.65) * (opts.grainScale || 1);
    },
    update(time,pixelRatio) {
      if (nightPocket) nightPocket.visible = time >= FIRST_GRAIN-1.85;
      lettering.visible = time >= FIRST_GRAIN + (opts.delay || 0);
      uniforms.uTime.value = time;
      uniforms.uDpr.value = pixelRatio;
    },
    dispose() {
      scene.remove(lettering);
      if (nightPocket) scene.remove(nightPocket);
      geometry.dispose();
      material.dispose();
    },
  };
}

// 音乐
// 相机、合成与播放
const canvas = document.querySelector('#tree-canvas');
const letterSlot = document.querySelector('.letter-slot');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true
});
session.onStop(() => renderer.dispose());
if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) {
  throw new Error('This GPU cannot draw the half-float bloom targets.');
}
renderer.debug.onShaderError = () => { throw new Error('The GPU could not compile a scene shader.'); };
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#070e0b');
const camera = new THREE.PerspectiveCamera(35, 1, .1, 140);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .34, .36, .83);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// 背景（山脊、地面、夜尘、极光）放进同一个舞台组：视角绕树一圈时整块背景跟着转，
// 任何角度都有完整的天际线，不会露出布景的背面。
const stageRig = new THREE.Group();
stageRig.name = 'StageRig';
scene.add(stageRig);
const atmosphere = createStage(scene, stageRig);
const prelude = createPrelude(scene);
const comet = createComet(scene);
const pine = createPine(scene);
const trunk = createTrunk(scene);
const ornaments = createOrnaments(scene, pine);
const frameOrnament = createFrameOrnament(scene, pine, THREE, camera);
window.__noelFrames = frameOrnament;
const options = new URLSearchParams(window.location.search);
const requestedFace = options.get('font');
const setting = options.get('scene');
const previewFinale = ['script', 'avenir', 'didot'].includes(requestedFace) || ['lake', 'snow'].includes(setting);
const spindrift = setting === 'snow' ? createSpindrift(scene) : null;
const snowfall = createSnowfall(scene);
const grove = createGrove(stageRig);
const lettering = createLettering(scene, requestedFace);
const summit = createSummit(scene);
const aurora = createAurora(scene, stageRig);
const layers = [atmosphere, spindrift, prelude, comet, pine, trunk, summit, aurora, snowfall, grove, lettering].filter(Boolean);
const cues = [...document.querySelectorAll('[data-at]')].map(node => ({
  node, at: Number(node.dataset.at), visible: false
}));

// ───────────── 开场写名字 / 汇聚祝福 / 结尾烟花 ─────────────
const nameCard = document.getElementById('name-card');
const nameInput = document.getElementById('name-input');
const nameSlot = document.getElementById('name-slot');
const fireworksCanvas = document.getElementById('fireworks-canvas');
const fireworksToggle = document.getElementById('fireworks-toggle');
const fireworks = fireworksCanvas && typeof initFireworks === 'function' ? initFireworks(fireworksCanvas) : null;
const FINALE_AT = FIRST_GRAIN;
let blessing = null;
let finaleFired = false;
let greetingFired = false;
let gateOpen = options.has('auto') || options.has('final') || previewFinale;
let letterHold = false;
if (gateOpen && nameCard) nameCard.hidden = true;

function triggerGreeting() {
  if (greetingFired) return;
  greetingFired = true;
  triggerFinale();
  window.__noelGreeting?.play?.();
}

function buildName(text) {
  if (!nameSlot) return;
  nameSlot.hidden = false;
  const label = nameSlot.querySelector('.sr-only');
  if (label) label.textContent = text;
  try {
    blessing = createLettering(scene, 'name', text, {
      font: NAME_FONT, delay: .04, order: 13, grainScale: 1.18, boost: 1.4,
      pocket: { order: 12.6, alpha: .7, feather: .3 }
    });
    layers.push(blessing);
    resize();
  } catch (error) { console.warn('名字没有汇成粒子：', error); }
}

function openGate(rawName) {
  if (gateOpen || letterHold) return;
  gateOpen = true;
  const text = String(rawName || '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (nameCard) {
    nameCard.classList.add('is-gone');
    window.setTimeout(() => { nameCard.hidden = true; }, 520);
  }
  if (text) {
    // 名字要用毛笔字体采样：先把字体取回来再落字，最多等 3 秒，取不到就用系统楷体。
    let spawned = false;
    const spawn = () => {
      if (spawned) return;
      spawned = true;
      buildName(text);
    };
    const face = document.fonts && document.fonts.load
      ? document.fonts.load(`400 120px ${NAME_FACE}`, text) : null;
    if (face && face.then) face.then(spawn, spawn);
    else spawn();
    window.setTimeout(spawn, 3000);
  }
  startTime = performance.now();
  playbackOffset = 0;
  window.__noelGreeting?.prime?.();
}
window.__noelStart = openGate;
window.__noelLetter = {
  hold() {
    if (gateOpen) return;
    letterHold = true;
    window.clearTimeout(gateTimer);
    if (nameCard) {
      nameCard.hidden = false;
      nameCard.classList.add('is-gone');
    }
  },
  release() {
    if (gateOpen) return;
    letterHold = false;
    if (nameCard) {
      nameCard.hidden = false;
      nameCard.classList.remove('is-gone');
      nameCard.classList.add('is-ready');
    }
    window.clearTimeout(gateTimer);
    gateTimer = window.setTimeout(() => { if (!gateOpen && !letterHold) openGate(''); }, 30000);
  },
  start(name) {
    letterHold = false;
    window.clearTimeout(gateTimer);
    openGate(name);
  },
};
window.__noelShow = {
  state: () => ({
    gate: gateOpen, finale: finaleFired, greeting: greetingFired,
    fireworks: !!fireworks?.isOn(), music: !!window.__noelAudio, name: !!blessing,
  }),
  finale: () => { openGate(''); playFrom(FINALE_AT); },
};

function triggerFinale() {
  if (finaleFired) return;
  finaleFired = true;
  fireworks?.start();
  if (fireworksToggle) {
    fireworksToggle.hidden = false;
    fireworksToggle.setAttribute('aria-pressed', 'true');
    fireworksToggle.textContent = '关闭烟花';
  }
}

nameCard?.addEventListener('submit', event => {
  event.preventDefault();
  openGate(nameInput ? nameInput.value : '');
});
document.getElementById('name-skip')?.addEventListener('click', () => openGate(''));
let gateTimer = window.setTimeout(() => { if (!gateOpen && !letterHold) openGate(''); }, 30000);
session.onStop(() => window.clearTimeout(gateTimer));

fireworksToggle?.addEventListener('click', () => {
  if (!fireworks) return;
  if (fireworks.isOn()) {
    fireworks.stop();
    fireworksToggle.setAttribute('aria-pressed', 'false');
    fireworksToggle.textContent = '烟花';
  } else {
    fireworks.resume();
    fireworksToggle.setAttribute('aria-pressed', 'true');
    fireworksToggle.textContent = '关闭烟花';
  }
});

const mix = THREE.MathUtils.lerp;
const ease = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);
const focus = new THREE.Vector3();
const viewOffset = new THREE.Vector3();
const lead = [0, 0, 0];
let pixelHeight = 1;
let aspect = 1;
let finalHeight = 10;
let finalX = 0;
let finalY = 0;
let startTime = performance.now();
let playbackOffset = 0;
let animationFrame;
const settledTime = 19;

// ───────────── 鼠标 / 触摸交互 ─────────────
// 拖动旋转 · 滚轮或双指缩放 · 按住让星尘扩散，松手归位。
const view = {
  yaw: 0, pitch: 0, zoom: 1,
  yawGoal: 0, pitchGoal: 0, zoomGoal: 1,
  hold: 0, holdGoal: 0, holdLatch: false,
  down: false, moved: false, downAt: 0, lastMoveAt: 0, pointerId: null,
  lastX: 0, lastY: 0, startX: 0, startY: 0,
};
// 手势识别（gestures.js）写这里：手是否在画面里、掌心位置、是否张开/捏合。
const gesture = { present: false, x: .5, y: .5, burst: false, zoom: null, kind: 'IDLE' };
window.__noelGesture = gesture;
const pointers = new Map();
window.__noelView = view;
let pinchSpan = 0, pinchBase = 1, frameClock = 0, hoverHot = false;
let lastGestureKind = 'IDLE';
let gestureZoomMute = 0;
let gesturePhotoOpen = false;
let gesturePhotoHold = 0;
let photoReleaseGuard = false;
window.__noelGestureDebug = () => ({
  photo: gesturePhotoOpen, last: lastGestureKind, mute: gestureZoomMute,
  photoHold: gesturePhotoHold, releaseGuard: photoReleaseGuard
});

function resetView(soft) {
  view.yawGoal = 0;
  view.pitchGoal = 0;
  view.zoomGoal = 1;
  if (!soft) {
    view.yaw = 0;
    view.pitch = 0;
    view.zoom = 1;
    view.hold = 0;
    view.holdGoal = 0;
  }
}
function redrawStill() {
  if (!motionPreference.matches) return;
  view.yaw = view.yawGoal;
  view.pitch = view.pitchGoal;
  view.zoom = view.zoomGoal;
  view.hold = 0;
  renderFrame(settledTime);
}
function endPointer(event) {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchSpan = 0;
  if (event.pointerId !== view.pointerId) return;
  const tap = !view.moved && !view.holdLatch && performance.now() - view.downAt < 380;
  view.down = false;
  view.pointerId = null;
  view.holdLatch = false;
  // 只松开目标，星尘沿原路缓缓收回。
  view.holdGoal = 0;
  canvas.classList.remove('is-pressed', 'is-dragging');
  // 轻点相框：放大并展示照片
  if (tap && frameOrnament && event.type === 'pointerup') {
    frameOrnament.click(event.clientX, event.clientY);
  }
  redrawStill();
}

canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* 触摸设备不支持时忽略 */ }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchSpan = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    pinchBase = view.zoomGoal;
    view.down = false;
    view.hold = 0;
    view.holdGoal = 0;
    canvas.classList.remove('is-pressed', 'is-dragging');
    return;
  }
  if (pointers.size !== 1) return;
  view.down = true;
  view.moved = false;
  view.holdLatch = false;
  view.downAt = performance.now();
  view.lastMoveAt = view.downAt;
  view.pointerId = event.pointerId;
  view.lastX = view.startX = event.clientX;
  view.lastY = view.startY = event.clientY;
  canvas.classList.add('is-pressed');
  redrawStill();
});

canvas.addEventListener('pointermove', event => {
  if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (!view.down && frameOrnament) {
    const hot = frameOrnament.pick(event.clientX, event.clientY);
    if (hot !== hoverHot) {
      hoverHot = hot;
      canvas.style.cursor = hot ? 'pointer' : '';
    }
  }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const span = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    view.zoomGoal = THREE.MathUtils.clamp(pinchBase * (pinchSpan / span), .80, 1.24);
    redrawStill();
    return;
  }
  if (!view.down || event.pointerId !== view.pointerId) return;
  const dx = event.clientX - view.lastX;
  const dy = event.clientY - view.lastY;
  view.lastX = event.clientX;
  view.lastY = event.clientY;
  if (dx || dy) view.lastMoveAt = performance.now();
  if (!view.moved && Math.hypot(event.clientX - view.startX, event.clientY - view.startY) > 5) {
    // 已经在扩散时拖动，就带着散开的星尘一起转；还没扩散则只旋转。
    view.moved = true;
    canvas.classList.add('is-dragging');
  }
  if (!view.moved) return;
  view.yawGoal -= dx * .0026;
  view.pitchGoal = THREE.MathUtils.clamp(view.pitchGoal + dy * .0018, -.24, .28);
  redrawStill();
});

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('lostpointercapture', endPointer);

canvas.addEventListener('wheel', event => {
  event.preventDefault();
  const step = Math.exp(THREE.MathUtils.clamp(event.deltaY, -120, 120) * .0016);
  view.zoomGoal = THREE.MathUtils.clamp(view.zoomGoal * step, .80, 1.24);
  redrawStill();
}, { passive: false });

// 双击回到时间轴原本的机位
canvas.addEventListener('dblclick', () => {
  resetView(true);
  redrawStill();
});

const interactionHint = document.querySelector('#interaction-hint');
const hintTimer = setTimeout(() => interactionHint?.classList.add('is-idle'), 28000);
session.onStop(() => clearTimeout(hintTimer));


function resize() {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  aspect = width / height;
  pixelHeight = height;
  const mobile = width < 700;
  const tablet = width >= 700 && width <= 950;
  const canvasRect = canvas.getBoundingClientRect();
  const slot = letterSlot.getBoundingClientRect();
  const box = { x: slot.left - canvasRect.left, y: slot.top - canvasRect.top,
    width: slot.width, height: slot.height };
  const portraitSpace = mobile ? box.y : height;
  lettering.resize(width, height, box);
  if (blessing && nameSlot) {
    const nr = nameSlot.getBoundingClientRect();
    blessing.resize(width, height, {
      x: nr.left - canvasRect.left, y: nr.top - canvasRect.top,
      width: Math.max(1, nr.width), height: Math.max(1, nr.height)
    });
  }
  finalHeight = Math.max(9.65 * height / Math.max(1, portraitSpace), (tablet ? 10.48 : 6.84) / aspect);
  finalX = tablet ? .155 * finalHeight * aspect : 0;
  finalY = .32 - .5 * finalHeight * (1 - portraitSpace / height);
  spindrift?.resize(width, height, finalHeight, finalX, finalY);
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  if (motionPreference.matches) renderFrame(settledTime);
}

// A slow dolly across the night dust precedes the close tracking shot. A
// longer portrait lens gradually compresses the last, fully grown silhouette.
function frameCamera(t) {
  const openingHeight = Math.max(5.82, 3.7 / aspect);
  const inhale = ease(.35,2.70,t);
  const track = ease(2.50,3.35,t);
  const widen = ease(3.98,5.95,t);
  const portrait = ease(5.53,9.56,t);
  sampleFlight(flightProgress(t - .11), 0, lead);
  const close = mix(openingHeight,Math.max(4.38,3.42/aspect),inhale);
  let height = mix(close, Math.max(4.45,4.05/aspect), track);
  height = mix(mix(height,Math.max(8.43,5.18/aspect),widen),finalHeight,portrait);
  const trackedX = mix(-.28+.35*inhale, .56*lead[0],track);
  const trackedY = mix(-2.62-.49*inhale, lead[1]+.025,track);
  const skyBeat = ease(11.32,12.65,t)*(1-ease(14.4,16.45,t));
  height *= 1.+.035*skyBeat;
  const x = mix(mix(trackedX,.06,widen),finalX,portrait);
  const y = mix(mix(trackedY,1.47,widen),finalY,portrait)+.14*skyBeat;
  const yaw = -.19 + .23*inhale + .14*ease(2.65,4.07,t) - .31*ease(4.05,6.72,t)
    + .16*ease(6.7,10.6,t) + .036*Math.sin(Math.max(0,t-CREST_END)*.18);
  const pitch = .045+.04*inhale-.05*track+.035*portrait;
  const roll = -.027*Math.sin(flightProgress(t)*Math.PI*2)*track*(1-widen);
  camera.fov = mix(35,20,portrait);
  camera.aspect = aspect;
  const distance = height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  focus.set(x,y,0);
  camera.position.set(x + distance*Math.sin(yaw)*Math.cos(pitch),
    y + distance*Math.sin(pitch),distance*Math.cos(yaw)*Math.cos(pitch));
  camera.up.set(Math.sin(roll),Math.cos(roll),0);
  camera.lookAt(focus);

  // 鼠标交互：拖动绕树旋转、滚轮缩放，叠加在时间轴机位之上。
  if (view.yaw || view.pitch || view.zoom !== 1) {
    viewOffset.copy(camera.position).sub(focus);
    const orbitDistance = viewOffset.length() * view.zoom;
    if (orbitDistance > .001) {
      const azimuth = Math.atan2(viewOffset.x, viewOffset.z) + view.yaw;
      const elevation = THREE.MathUtils.clamp(
        Math.asin(THREE.MathUtils.clamp(viewOffset.y / viewOffset.length(), -1, 1)) + view.pitch,
        -.92, 1.02);
      camera.position.set(
        focus.x + orbitDistance * Math.cos(elevation) * Math.sin(azimuth),
        focus.y + orbitDistance * Math.sin(elevation),
        focus.z + orbitDistance * Math.cos(elevation) * Math.cos(azimuth));
      camera.lookAt(focus);
    }
  }
  // 背景整块跟着水平旋转，绕树一圈都不会看到布景背面。
  stageRig.rotation.y = view.yaw;

  camera.updateProjectionMatrix();
  return height;
}

function renderFrame(t) {
  const ratio = renderer.getPixelRatio();
  const viewHeight = frameCamera(t);
  sampleBeat();
  holdLevel = view.hold;
  for (const layer of layers) layer.update(t, ratio, beatAccent);
  ornaments.update(t, ratio, pixelHeight, viewHeight);
  frameOrnament?.update(t, ratio, pixelHeight, viewHeight, holdLevel, camera.fov, beatAccent);
  const passingLight = ease(WOOD_SET-.08,WOOD_SET+.25,t) * (1-ease(CREST_END,CREST_END+.5,t));
  bloom.strength = (.185 + .09*ease(2.45,3.5,t) + .07*ease(6.8,9.5,t) + .06*passingLight);
  renderer.toneMappingExposure = 1.04;
  composer.render();
  frameOrnament?.renderReturn?.(renderer);
  for (const cue of cues) {
    const visible = t >= cue.at;
    if (visible === cue.visible) continue;
    cue.node.classList.toggle('is-visible', visible);
    cue.visible = visible;
  }
}

function tick(now) {
  const delta = frameClock ? Math.min(.05, (now - frameClock) / 1000) : 1/60;
  frameClock = now;
  // 开场卡片还在等名字：夜空定格，时间轴先不走
  if (!gateOpen) {
    // 开场卡片还在：时间轴不走，但雪花继续落，画面是活的
    snowfall.offset += delta;
    renderFrame(.42);
    animationFrame = requestAnimationFrame(nextFrame);
    return;
  }
  if (view.down && pointers.size < 2 && performance.now() - view.lastMoveAt > 380) {
    // 按住不动就散开；散开后再拖动，星尘跟着视角一起转，不会收回。
    view.holdLatch = true;
  }
  const nowMs = performance.now();
  const viewerEl = document.getElementById('photo-viewer');
  const viewerOpen = !!viewerEl && !viewerEl.hidden;
  const pinching = gesture.present && gesture.kind === 'PINCH';
  const normalHoldGoal = view.holdLatch || gesture.burst ? 1 : 0;
  // 关闭照片时的张手只是“取消捏合”，不能顺手再触发一次扩散。
  // 回到中立/握拳或手消失后，即恢复平时的手势逻辑。
  if (photoReleaseGuard && (!gesture.present || gesture.kind === 'HOVER' || gesture.kind === 'FIST' || gesture.kind === 'IDLE')) {
    photoReleaseGuard = false;
  }
  // 捏合起点落在相框上：捏合期间持续查看；松开捏合立即关闭，与参考项目一致。
  if (pinching && lastGestureKind !== 'PINCH' && !viewerOpen && frameOrnament) {
    const rect = canvas.getBoundingClientRect();
    const gx = rect.left + Math.min(1, Math.max(0, gesture.x)) * rect.width;
    const gy = rect.top + Math.min(1, Math.max(0, gesture.y)) * rect.height;
    if (frameOrnament.openAt(gx, gy)) {
      gesturePhotoOpen = true;
      // 记住捏合前的树体状态；扩散中打开照片不会再汇聚。
      gesturePhotoHold = view.hold > .45 || view.holdGoal > .45 ? 1 : 0;
      photoReleaseGuard = false;
      gestureZoomMute = nowMs + 1200;
    }
  }
  if (gesturePhotoOpen && !pinching) {
    window.__noelAlbum?.closeViewer();
    frameOrnament?.close();
    gesturePhotoOpen = false;
    // 在这一次取消捏合的后续 OPEN 期间继续保持原状态，避免照片关闭时二次扩散。
    photoReleaseGuard = true;
    gestureZoomMute = nowMs + 320;
  }
  view.holdGoal = gesturePhotoOpen || photoReleaseGuard ? gesturePhotoHold : normalHoldGoal;
  lastGestureKind = gesture.present ? gesture.kind : 'IDLE';
  // 看照片时不推拉或旋转镜头；空白处捏合仍保留原来的缩放能力。
  if (gesture.present && gesture.zoom && nowMs > gestureZoomMute && !gesturePhotoOpen) {
    view.zoomGoal = gesture.zoom;
  }
  // 握拳/捏合时同样可以左右转向：之前被 pinch 分支整段挡掉，画面纹丝不动。
  // 只在星光已经扩散、或正在看照片时让位，免得手一抖就把画面转走。
  const expandedView = view.hold > .32 || view.holdGoal > .32;
  if (gesture.present && !viewerOpen && !gesturePhotoOpen && !(pinching && expandedView)) {
    const push = gesture.x - .5;
    if (Math.abs(push) > .07) {
      view.yawGoal -= Math.sign(push) * (Math.abs(push) - .07) * delta * 2.2;
    }
  }
  const follow = 1 - Math.exp(-delta * 7.5);
  view.yaw += (view.yawGoal - view.yaw) * follow;
  view.pitch += (view.pitchGoal - view.pitch) * follow;
  view.zoom += (view.zoomGoal - view.zoom) * follow;
  const bloom = 1 - Math.exp(-delta * (view.holdGoal > view.hold ? 3.0 : 1.9));
  view.hold += (view.holdGoal - view.hold) * bloom;
  if (!view.down && view.hold < .0012) { view.hold = 0; view.holdGoal = 0; }
  const clock = playbackOffset + Math.max(0, now - startTime) / 1000;
  if (!greetingFired && clock >= FIRST_GRAIN) triggerGreeting();
  if (!finaleFired && clock >= FINALE_AT) triggerFinale();
  renderFrame(clock);
  animationFrame = requestAnimationFrame(nextFrame);
}

function refreshMotion() {
  cancelAnimationFrame(animationFrame);
  if (motionPreference.matches) {
    renderFrame(settledTime);
    return;
  }
  animationFrame = requestAnimationFrame(nextFrame);
}

function playFrom(seconds) {
  startTime = performance.now();
  playbackOffset = seconds;
  if (seconds === 0) {
    resetView();
    finaleFired = false;
    greetingFired = false;
    fireworks?.reset();
    fireworks?.stop();
    window.__noelGreeting?.reset?.();
    if (fireworksToggle) {
      fireworksToggle.setAttribute('aria-pressed', 'false');
      fireworksToggle.textContent = '烟花';
      fireworksToggle.hidden = true;
    }
  }
  refreshMotion();
}

const nextFrame = session.guard(tick);
const resizeScene = session.guard(resize);
const changeMotion = session.guard(refreshMotion);
const replay = session.guard(() => playFrom(0));
const replayButton = document.querySelector('#replay');
const observer = new ResizeObserver(resizeScene);
session.onStop(() => {
  cancelAnimationFrame(animationFrame);
  observer.disconnect();
  motionPreference.removeEventListener('change', changeMotion);
  replayButton.removeEventListener('click', replay);
});
observer.observe(canvas);
observer.observe(letterSlot);
if (nameSlot) observer.observe(nameSlot);
motionPreference.addEventListener('change', changeMotion);
replayButton.addEventListener('click', replay);
resize();
// 开场：先让夜色和雪落起来，卡片随后弹入，等名字写好再让时间轴起步
if (!gateOpen) {
  renderFrame(.42);
  window.setTimeout(() => nameCard?.classList.add('is-ready'), 760);
}
// Warm the three scene phases before starting the clock on the opening dust.
if (!motionPreference.matches) {
  for (const cueTime of [settledTime, 8.3, 4.15, 0]) renderFrame(cueTime);
}
// Preview links go straight to the final composition.
playFrom(previewFinale ? settledTime : 0);
}


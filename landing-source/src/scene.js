import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';

export const SLOTS = [-3.5, -2.3, -1.1, 0.1, 1.3];
export const RING_AT = new THREE.Vector3(3.72, 0, 1.9);
export const BRUSH_LABEL_Y = -5.62;
const ACCENTS = [0x86B5A3, 0xB7A1CC, 0xC4432F, 0xD9899F, 0x3A3F48];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const lerp = THREE.MathUtils.lerp;

/* ---------- geometry: a rounded-rectangle outline swept through a side profile ---------- */
function outline(w, h, r) {
  const pts = [], x = w / 2, y = h / 2; r = Math.max(.001, Math.min(r, x, y));
  const CORNER = 20, SX = 110, SY = 24;
  const arc = (cx, cy, a0) => { for (let i = 0; i < CORNER; i++) { const a = a0 + (i / CORNER) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  const line = (x0, y0, x1, y1, n) => { for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
  line(x, -y + r, x, y - r, SY); arc(x - r, y - r, 0);
  line(x - r, y, -x + r, y, SX); arc(-x + r, y - r, Math.PI / 2);
  line(-x, y - r, -x, -y + r, SY); arc(-x + r, -y + r, Math.PI);
  line(-x + r, -y, x - r, -y, SX); arc(x - r, -y + r, Math.PI * 1.5);
  return pts;
}
/* profile: [[inset, z], ...] from back to front. cap closes the front face. skip(x,y) cuts notches. */
function sweep(w, h, r, profile, { cap = false, skip = null } = {}) {
  const rings = profile.map(([i, z]) => outline(w - 2 * i, h - 2 * i, r - i).map(p => [p[0], p[1], z]));
  const n = rings[0].length, pos = [], uv = [], idx = [];
  const push = p => { pos.push(p[0], p[1], p[2]); uv.push(p[0] / w + .5, p[1] / h + .5); return pos.length / 3 - 1; };
  rings.forEach(rg => rg.forEach(push));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    if (skip && skip(rings[0][i][0], rings[0][i][1])) continue;
    const a = j * n + i, b = j * n + k, c = (j + 1) * n + k, d = (j + 1) * n + i;
    idx.push(a, b, c, a, c, d);
  }
  if (cap) {
    const last = (rings.length - 1) * n, z = profile[profile.length - 1][1], centre = push([0, 0, z]);
    for (let i = 0; i < n; i++) idx.push(centre, last + i, last + (i + 1) % n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function pillow(w, h, r, z0, z1, bevel, opts = {}) {
  const prof = [[0, z0], [0, z1 - bevel]];
  for (let k = 1; k <= 10; k++) { const a = k / 10 * Math.PI / 2; prof.push([bevel * (1 - Math.cos(a)), z1 - bevel + bevel * Math.sin(a)]); }
  return sweep(w, h, r, prof, { cap: true, ...opts });
}

/* ---------- toothbrush: a superellipse loft along a measured profile ---------- */
const PROFILE = [[-.3, .085, .07], [0, .082, .072], [.55, .085, .075], [1.0, .12, .1], [1.45, .235, .17], [1.95, .285, .2], [2.6, .265, .19], [3.3, .215, .17], [3.95, .165, .15], [4.3, .19, .16], [4.48, .16, .14]];
function sampleProfile(s) {
  let i = 0; while (i < PROFILE.length - 2 && s > PROFILE[i + 1][0]) i++;
  const p0 = PROFILE[Math.max(0, i - 1)], p1 = PROFILE[i], p2 = PROFILE[i + 1], p3 = PROFILE[Math.min(PROFILE.length - 1, i + 2)];
  const t = clamp((s - p1[0]) / (p2[0] - p1[0]));
  const cr = k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t);
  return [Math.max(.02, cr(1)), Math.max(.02, cr(2))];
}
function loft(s0, s1, radius, segs = 90, round = 40, exp = 2.6) {
  const pos = [], idx = [];
  for (let j = 0; j <= segs; j++) {
    const s = lerp(s0, s1, j / segs); let [rx, rz] = radius(s);
    for (let i = 0; i < round; i++) {
      const a = i / round * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
      pos.push(Math.sign(c) * Math.pow(Math.abs(c), 2 / exp) * rx, -s, Math.sign(n) * Math.pow(Math.abs(n), 2 / exp) * rz);
    }
  }
  for (let j = 0; j < segs; j++) for (let i = 0; i < round; i++) {
    const k = (i + 1) % round, a = j * round + i, b = j * round + k, c = (j + 1) * round + k, d = (j + 1) * round + i;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const endRound = (s, a, b, len) => { const e = Math.min(s - a, b - s) / len; return e >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e))); };

function makeBrush(i, shared) {
  const g = new THREE.Group(), body = shared.brushWhite, accent = new THREE.MeshPhysicalMaterial({ color: ACCENTS[i], roughness: .46, clearcoat: .35, clearcoatRoughness: .4, sheen: .4, sheenColor: 0xffffff });
  g.add(new THREE.Mesh(shared.handle, body));
  g.add(new THREE.Mesh(shared.grip, accent));
  for (let k = 0; k < 6; k++) {
    const s = 2.02 + k * .17, [rx, rz] = sampleProfile(s);
    const ridge = new THREE.Mesh(new RoundedBoxGeometry(rx * 1.15, .045, .05, 2, .02), accent);
    ridge.position.set(0, -s, rz * 1.075); g.add(ridge);
  }
  const head = new THREE.Mesh(new RoundedBoxGeometry(.34, .86, .15, 4, .07), body); head.position.set(0, .66, 0); g.add(head);
  const bristles = new THREE.InstancedMesh(shared.tuft, shared.bristle, 24), m = new THREE.Matrix4(), col = new THREE.Color();
  for (let r = 0, n = 0; r < 8; r++) for (let c = 0; c < 3; c++, n++) {
    m.makeTranslation((c - 1) * .095, .37 + r * .085, .15); bristles.setMatrixAt(n, m);
    bristles.setColorAt(n, col.setHex(r === 2 || r === 5 ? 0x8FD3E6 : 0xF4F6F8));
  }
  g.add(bristles);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.brush = i; } });
  const hit = new THREE.Mesh(new THREE.BoxGeometry(.95, 4.7, .9), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = -2.2; hit.userData.brush = i; g.add(hit);
  g.position.set(SLOTS[i], -.72, 1.3);
  return { g, hit, lift: 0, tilt: 0 };
}

/* ---------- the ring: a lit glass light-pipe that fills like liquid ---------- */
const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;
function ringMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: 1 } }, transparent: true,
    vertexShader: `varying vec3 vP,vN,vV; void main(){vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform float uFill,uTime,uPower,uCycle,uOpacity; varying vec3 vP,vN,vV; ${NOISE}
    void main(){
      vec3 N=normalize(vN),V=normalize(vV); float face=clamp(dot(N,V),0.,1.);
      float a=fract(atan(vP.x,vP.y)/6.2831853);
      float tube=length(vP.xy)-.66;
      /* liquid front: the meniscus wobbles while filling */
      float wob=(noise(vec2(tube*38.,uTime*5.))-.5)*.018*step(uFill,.995);
      float filled=smoothstep(uFill+.004,uFill-.004,a+wob)*step(.001,uFill);
      if(uFill>.999) filled=1.;
      float flow=noise(vec2(a*26.-uTime*2.2,tube*30.))*.6+noise(vec2(a*61.+uTime*3.1,tube*55.))*.4;
      float d=a-uFill; d=d-floor(d+.5);
      float head=exp(-abs(d)*70.)*step(.004,uFill)*(1.-step(.996,uFill));
      float comet=pow(fract(a-uTime*.85),7.)+pow(fract(a-uTime*.85+.5),7.);
      vec3 indigo=vec3(.10,.035,.75), blue=vec3(.02,.24,1.), cyan=vec3(.06,.9,1.);
      vec3 liquid=mix(indigo,blue,smoothstep(.05,.55,face));
      liquid=mix(liquid,cyan,smoothstep(.55,.93,face+ (flow-.5)*.3));
      liquid+=vec3(.55,.9,1.)*pow(face,22.)*(.25+flow*.45);
      liquid*=.72+.42*flow+comet*1.5*uCycle;
      /* light caught inside the glass: moving caustic filaments and a hot core down the tube */
      float r1=1.-abs(noise(vec2(a*34.-uTime*1.3,tube*70.+uTime*.7))*2.-1.);
      float r2=1.-abs(noise(vec2(a*57.+uTime*1.9,tube*90.-uTime*.5))*2.-1.);
      float caustic=pow(r1*r2,5.);
      float core=exp(-pow(tube/.021,2.));
      liquid+=vec3(.1,.7,1.)*caustic*.85+vec3(.35,.9,1.)*core*.3*(.6+flow*.5);
      liquid+=vec3(.22,.05,.85)*pow(1.-face,2.)*.45;
      vec3 glass=vec3(.012,.012,.04)+indigo*.07*(1.-face);
      vec3 col=mix(glass,liquid*uPower,filled);
      col+=vec3(.6,.95,1.)*head*3.5;
      vec3 L=normalize(vec3(-.5,.7,.6)); col+=vec3(1.)*pow(max(dot(reflect(-L,N),V),0.),50.)*.9;
      gl_FragColor=vec4(col,uOpacity);
    }`
  });
}
function haloMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main(){vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uFill,uTime,uPower,uOpacity; varying vec2 vU;
    void main(){ float r=length(vU)*1.7; float a=fract(atan(vU.x,vU.y)/6.2831853);
      float lit=mix(.12,1.,smoothstep(uFill+.06,uFill-.02,a)); if(uFill>.999) lit=1.;
      float g=exp(-abs(r-.66)*7.5)*.24+exp(-abs(r-.66)*22.)*.2;
      vec3 c=mix(vec3(.12,.03,.95),vec3(.02,.42,1.),exp(-abs(r-.66)*9.));
      float breathe=.88+.12*sin(uTime*1.4);
      gl_FragColor=vec4(c*g*lit*uPower*breathe,uOpacity*smoothstep(1.7,1.0,r)); }`
  });
}
function makeRing(U, shared) {
  const g = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(.66, .135, 24, 160), shared.bezel); bezel.scale.z = .35; g.add(bezel);
  const pipeMat = ringMaterial(U), pipe = new THREE.Mesh(new THREE.TorusGeometry(.66, .084, 40, 260), pipeMat); pipe.position.z = .05; g.add(pipe);
  const haloMat = haloMaterial(U), halo = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 2.25), haloMat); halo.position.z = .07; halo.renderOrder = 4; g.add(halo);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.6, 64, 24, 0, Math.PI * 2, 0, Math.asin(.54 / 1.6)), shared.dome);
  dome.rotation.x = Math.PI / 2; dome.position.z = .1 - Math.cos(Math.asin(.54 / 1.6)) * 1.6; g.add(dome);
  const dot = new THREE.Mesh(new THREE.TorusGeometry(.058, .016, 10, 32), shared.dark); dot.position.z = .115; g.add(dot);
  return { g, pipeMat, haloMat, solid: [bezel, dome, dot] };
}

function wordmarkTexture() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 192;
  const x = c.getContext('2d'), k = 1536 / 200;
  x.scale(k, k); x.translate(2, 1.5);
  x.strokeStyle = '#1d2433'; x.lineWidth = 3.4; x.lineJoin = 'round';
  const P = (dx, d) => { x.save(); x.translate(dx, 0); x.stroke(new Path2D(d)); x.restore(); };
  const R = 'M1.7 20.3V1.7H9.2A5.05 5.05 0 0 1 9.2 11.8H1.7', S = 'M13 4.6C11.8 2.9 9.9 1.7 7.6 1.7C4.4 1.7 2.1 3.5 2.1 6C2.1 8.5 4.1 9.6 7.8 10.5C11.6 11.4 13.4 12.6 13.4 15.2C13.4 18.1 10.8 20.3 7.6 20.3C5 20.3 2.8 19 1.7 16.6';
  P(0, R); P(21.2, R + 'M7.2 11.8L13.4 20.3');
  const O = cx => { x.beginPath(); x.arc(cx, 11, 9.3, 0, 7); x.stroke(); };
  O(53.4); P(69.6, 'M1.7 20.3V1.7H12.3M1.7 11H10.6'); P(88.8, 'M1.7 1.7H12.3M1.7 11H12.3M1.7 20.3H12.3'); P(108, S); P(128.2, S); O(159.4); P(175.6, R + 'M7.2 11.8L13.4 20.3');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function coverGlowTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 512, 128);
  const blob = (cx, cy, rx, ry, col) => { x.save(); x.translate(cx, cy); x.scale(rx, ry); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); };
  blob(150, 66, 230, 92, 'rgba(255,128,150,1)'); blob(300, 58, 150, 82, 'rgba(214,140,196,.75)'); blob(440, 64, 120, 90, 'rgba(110,120,255,.5)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function envScene() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x07090d);
  const box = (w, h, col, k, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  box(14, 3.2, 0xffffff, 3.2, [-3, 9, 7]); box(2.2, 12, 0xbfd8ff, 2.4, [-11, 1, 3]); box(2.2, 12, 0xffe2c4, 1.7, [11, 0, 4]);
  /* a bathroom window: four panes with dark mullions, so the glossy lid and bezel reflect something believable */
  const win = new THREE.Group(); win.position.set(-9.5, 5.2, 5.5); win.lookAt(0, 0, 0); s.add(win);
  [[-.62, .72], [.62, .72], [-.62, -.72], [.62, -.72]].forEach(([u, v]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.35), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4e6).multiplyScalar(5.2), side: THREE.DoubleSide })); p.position.set(u, v, 0); win.add(p);
  });
  box(9, 1.2, 0xffffff, 1.5, [2, -7, 8]); box(10, 6, 0x223044, 1, [0, 1, 14]); box(1, 8, 0xffffff, 4, [7, 4, 8]);
  return s;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]shot/.test(location.search) });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
  renderer.transmissionResolutionScale = .5;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070a);
  const camera = new THREE.PerspectiveCamera(28, 1, .1, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene(), .03).texture;

  /* lights */
  const hemi = new THREE.HemisphereLight(0x8fa6c8, 0x1a1008, .25); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1e4, 1.5); key.position.set(-6, 8, 12); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 8, bottom: -10, near: 1, far: 40 });
  key.shadow.mapSize.set(1536, 1536); key.shadow.radius = 5; key.shadow.bias = -.0004; key.shadow.normalBias = .02; scene.add(key);
  const fill = new THREE.DirectionalLight(0x6f8cff, .45); fill.position.set(9, -1, 6); scene.add(fill);
  const point = (col, i, p, d = 9) => { const l = new THREE.PointLight(col, i, d, 1.8); l.position.set(...p); scene.add(l); return l; };
  const warmL = point(0xffb061, 3, [-2.6, -2.5, .55]), warmR = point(0xffb061, 2, [2.4, -2.5, .55]), warmTop = point(0xffc78a, 2, [0, 2.6, .5], 7);
  const ringLight = point(0x3355ff, 5, [3.72, -.2, 3.3], 5);
  const uvLightA = point(0x8a3dff, 0, [-2.3, -.1, 2.0], 6), uvLightB = point(0x8a3dff, 0, [.4, -.1, 2.0], 6);

  /* materials */
  const std = o => new THREE.MeshPhysicalMaterial(o);
  const shared = {
    shell: std({ color: 0xdcdde6, roughness: .2, clearcoat: 1, clearcoatRoughness: .12, side: THREE.DoubleSide }),
    inner: std({ color: 0xece6da, roughness: .38, clearcoat: .5, side: THREE.DoubleSide }),
    module: std({ color: 0xd4d4e2, roughness: .34, clearcoat: .8, clearcoatRoughness: .2 }),
    bezel: std({ color: 0x141726, roughness: .25, metalness: .6, clearcoat: 1 }),
    dome: std({ color: 0x555a70, roughness: .34, clearcoat: .6, clearcoatRoughness: .15 }),
    dark: std({ color: 0x0a0c12, roughness: .5 }),
    gold: std({ color: 0xb8975a, roughness: .3, metalness: .9 }),
    brushWhite: std({ color: 0xebe6dc, roughness: .24, clearcoat: .8, clearcoatRoughness: .15 }),
    bristle: std({ color: 0xffffff, roughness: .6 }),
    handle: loft(-.3, 4.48, s => { const [a, b] = sampleProfile(s), e = s > 4.3 ? Math.sqrt(Math.max(.02, 1 - Math.pow((s - 4.3) / .185, 2))) : 1; return [a * e, b * e]; }),
    grip: loft(1.72, 3.25, s => { const [a, b] = sampleProfile(s), e = endRound(s, 1.72, 3.25, .2); return [a * lerp(.55, 1.035, e), b * lerp(.8, 1.07, e)]; }, 60),
    tuft: new THREE.CylinderGeometry(.034, .04, .17, 10).rotateX(Math.PI / 2)
  };

  /* ---------- tiled wall ---------- */
  const COLS = 42, ROWS = 22, S = 2.05;
  const tiles = new THREE.InstancedMesh(new RoundedBoxGeometry(S - .045, S - .045, .3, 3, .05), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .44, envMapIntensity: .34 }), COLS * ROWS);
  const m4 = new THREE.Matrix4(), eu = new THREE.Euler(), col = new THREE.Color();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0, n = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++, n++) {
    eu.set((rnd() - .5) * .014, (rnd() - .5) * .014, 0); m4.makeRotationFromEuler(eu);
    m4.setPosition((x - COLS / 2 + .5) * S, (y - ROWS / 2 + .15) * S, -.15);
    tiles.setMatrixAt(n, m4); const v = rnd(); tiles.setColorAt(n, col.setRGB(.016 + v * .006, .024 + v * .007, .032 + v * .009));
  }
  tiles.receiveShadow = true; scene.add(tiles);
  const grout = new THREE.Mesh(new THREE.PlaneGeometry(COLS * S, ROWS * S), new THREE.MeshStandardMaterial({ color: 0x030405, roughness: 1 })); grout.position.z = -.14; scene.add(grout);

  /* contact shadow: the unit sits on the wall, so the wall darkens tight against it and falls away softly */
  const shadowU = { uA: { value: 1 } };
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(26, 17), new THREE.ShaderMaterial({
    uniforms: shadowU, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vP; void main(){vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uA; varying vec2 vP;
    float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    void main(){ vec2 p=vP-vec2(.3,-.95); float d=max(0.,box(p,vec2(5.05,1.51),1.28));
      float a=exp(-d*3.2)*.3+exp(-d*1.0)*.2+exp(-d*13.)*.26; gl_FragColor=vec4(0.,0.,0.,min(a,.7)*uA); }`
  }));
  contact.position.z = .02; scene.add(contact);

  /* light spilling from behind the unit onto the wall */
  const spillU = { uWarm: { value: 1 }, uUv: { value: 0 } };
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(26, 17), new THREE.ShaderMaterial({
    uniforms: spillU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uWarm,uUv; varying vec2 vP; ${NOISE}
    float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    void main(){ float d=max(0.,box(vP-vec2(0.,-.3),vec2(4.9,1.45),1.3));
      float below=smoothstep(.6,-2.4,vP.y+.3);
      float g=exp(-d*.55)*.1+exp(-d*2.6)*.18+exp(-d*1.2)*.22*below;
      vec3 c=mix(vec3(1.,.55,.22),vec3(1.,.72,.42),exp(-d*2.))*g*uWarm + vec3(.34,.1,1.)*(exp(-d*.7)*.13)*uUv;
      c*=.93+.14*noise(vP*9.);
      gl_FragColor=vec4(c,1.); }`
  }));
  spill.position.z = .03; scene.add(spill);

  /* ---------- the unit ---------- */
  const unit = new THREE.Group(); scene.add(unit);
  const mesh = (geo, mat, parent, pos, cast = true) => { const o = new THREE.Mesh(geo, mat); if (pos) o.position.set(...pos); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; };

  /* back tray with its raised glossy lip */
  const tray = new THREE.Group(); unit.add(tray);
  mesh(pillow(10.1, 3.02, 1.28, .22, .56, .1), shared.shell, tray, [0, -.33, 0]);
  mesh(sweep(10.1, 3.02, 1.28, [[0, .4], [0, .9], [.025, .99], [.08, 1.02], [.14, .99], [.19, .9], [.3, .56]]), shared.shell, tray, [0, -.33, 0]);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffb765 });
  mesh(new RoundedBoxGeometry(7.6, .06, .2, 2, .03), stripMat, tray, [0, -1.87, .46], false);

  /* light chamber: walls with a notch for each brush neck */
  const chamber = new THREE.Group(); unit.add(chamber);
  const CW = 6.7, CH = 1.72, CX = -1.12;
  mesh(pillow(CW, CH, .72, .56, .66, .03), shared.inner, chamber, [CX, -.02, 0]);
  mesh(sweep(CW, CH, .72, [[0, .6], [0, 1.16], [.04, 1.23], [.1, 1.23], [.14, 1.16], [.2, .66]], { skip: (x, y) => y < -CH / 2 + .02 && SLOTS.some(s => Math.abs(x + CX - s) < .25) }), shared.inner, chamber, [CX, -.02, 0]);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff1d4 }), uvMat = new THREE.MeshBasicMaterial({ color: 0x17102a });
  SLOTS.forEach(x => {
    mesh(new RoundedBoxGeometry(.24, .2, .06, 2, .02), shared.inner, chamber, [x, .54, .68], false);
    mesh(new THREE.PlaneGeometry(.13, .1), ledMat, chamber, [x, .54, .715], false);
  });
  for (let i = 0; i < 4; i++) {
    const x = SLOTS[i] + .6;
    mesh(new RoundedBoxGeometry(.24, .24, .05, 2, .02), shared.gold, chamber, [x, -.12, .675], false);
    mesh(new THREE.PlaneGeometry(.13, .13), uvMat, chamber, [x, -.12, .703], false);
    [.24, -.5].forEach(y => mesh(new THREE.CircleGeometry(.07, 24), shared.dark, chamber, [x, y, .665], false));
  }

  /* soft sleeves that take the brush heads */
  const pods = new THREE.Group(); unit.add(pods);
  const podMat = std({ color: 0xfbf4ea, roughness: .42, clearcoat: .3, emissive: 0xffdcae, emissiveIntensity: .22, transparent: true, opacity: .94 });
  const lathe = [[.001, .6], [.12, .585], [.21, .53], [.27, .42], [.29, .25], [.3, -.45], [.34, -.5], [.34, -.56]].map(p => new THREE.Vector2(p[0], p[1])).reverse();
  SLOTS.forEach(x => { const p = mesh(new THREE.LatheGeometry(lathe, 48), podMat, pods, [x, -.08, 1.15], false); p.scale.z = .82; p.renderOrder = 2; });

  /* control module with its own ring, visible when the cover is up */
  const ringU = { uFill: { value: 1 }, uTime: { value: 0 }, uPower: { value: 1 }, uCycle: { value: 0 } };
  const moduleG = new THREE.Group(); unit.add(moduleG);
  mesh(pillow(2.45, 2.02, .82, .56, 1.5, .24), shared.module, moduleG, [3.62, -.02, 0]);
  mesh(new RoundedBoxGeometry(.34, .1, .22, 2, .05), shared.dark, moduleG, [3.55, -1.04, .9], false);
  mesh(new THREE.CircleGeometry(.035, 16), new THREE.MeshBasicMaterial({ color: 0x3f6bff }), moduleG, [2.95, -.78, 1.505], false);
  const moduleRing = makeRing(ringU, shared); moduleRing.g.position.set(3.72, 0, 1.52); moduleRing.g.scale.setScalar(.82); moduleG.add(moduleRing.g);

  /* top hinge */
  [-2.6, 1.1].forEach(x => mesh(new RoundedBoxGeometry(.5, .16, .3, 2, .04), shared.inner, unit, [x, 1.1, 1.0]));

  /* frosted front cover, hinged along the top */
  const PIVOT = new THREE.Vector3(0, 1.14, 1.06);
  const lid = new THREE.Group(); lid.position.copy(PIVOT); unit.add(lid);
  const lidIn = new THREE.Group(); lidIn.position.copy(PIVOT).negate(); lid.add(lidIn);
  const coverMat = std({ color: 0xf1ecf3, roughness: .34, transmission: .42, thickness: .35, ior: 1.3, clearcoat: 1, clearcoatRoughness: .07, emissive: 0xffffff, emissiveMap: coverGlowTexture(), emissiveIntensity: .42, side: THREE.DoubleSide, transparent: true });
  const cover = mesh(pillow(10, 2.34, 1.0, 1.06, 1.86, .42), coverMat, lidIn); cover.renderOrder = 3;
  const seamMat = std({ color: 0xd9d6e2, roughness: .15, clearcoat: 1, transparent: true });
  mesh(sweep(10.03, 2.37, 1.015, [[0, 1.02], [0, 1.1], [.04, 1.13]]), seamMat, lidIn, null, false);
  const markMat = new THREE.MeshBasicMaterial({ map: wordmarkTexture(), transparent: true, depthWrite: false, toneMapped: false });
  const mark = mesh(new THREE.PlaneGeometry(2.5, .3125), markMat, lidIn, [-2.95, 0, 1.868], false); mark.renderOrder = 5;
  const lidRing = makeRing(ringU, shared); lidRing.g.position.set(3.72, 0, 1.87); lidIn.add(lidRing.g);
  const lidEdgeMat = new THREE.MeshBasicMaterial({ color: 0xb9a6ff, transparent: true, opacity: 0 });
  mesh(sweep(10, 2.34, 1.0, [[.02, 1.56], [.045, 1.69]]), lidEdgeMat, lidIn, null, false);

  /* brushes */
  const brushes = SLOTS.map((_, i) => { const b = makeBrush(i, shared); unit.add(b.g); return b; });

  /* ultraviolet: beams + drifting motes, drawn only during a cycle (UVC itself is invisible) */
  const uvU = { uUv: { value: 0 }, uTime: ringU.uTime };
  const beams = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.9), new THREE.ShaderMaterial({
    uniforms: uvU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uUv,uTime; varying vec2 vP; ${NOISE}
    void main(){ float x=vP.x-1.12+1.12; float g=0.;
      for(int i=0;i<4;i++){ float cx=-1.78+float(i)*1.2; float dx=abs(vP.x-cx); g+=exp(-dx*dx*(5.-abs(vP.y)*1.6))*(.75+.25*sin(uTime*4.+float(i)*1.7)); }
      float sweep=exp(-pow((vP.x-(fract(uTime*.42)*9.-4.5))*1.8,2.));
      float fall=smoothstep(.95,.3,abs(vP.y))*smoothstep(3.3,2.6,abs(vP.x));
      float n=.75+.5*noise(vec2(vP.x*5.,vP.y*5.-uTime*2.));
      gl_FragColor=vec4(vec3(.36,.12,1.)*(g*.15+sweep*.22)*fall*n*uUv,1.); }`
  }));
  beams.position.set(CX, -.02, 1.6); beams.renderOrder = 6; unit.add(beams);

  const points = (count, place, material) => {
    const p = new Float32Array(count * 3), s = new Float32Array(count * 4), v = new THREE.Vector3();
    for (let i = 0; i < count; i++) { place(v, i); p.set([v.x, v.y, v.z], i * 3); s.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 4));
    const o = new THREE.Points(g, material); o.frustumCulled = false; return o;
  };
  const dotFrag = `varying float vA; uniform vec3 uCol; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(uCol*smoothstep(.5,.05,d)*vA,1.); }`;
  const ptsMat = (uniforms, vert) => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: dotFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const dustU = { uTime: ringU.uTime, uA: { value: 1 }, uPx: { value: 1 }, uCol: { value: new THREE.Color(1, .8, .58) } };
  const dust = points(260, v => v.set((rnd() - .5) * 22, (rnd() - .5) * 13 - 1, .4 + rnd() * 6), ptsMat(dustU, `attribute vec4 seed; uniform float uTime,uA,uPx; varying float vA;
    void main(){ vec3 p=position; p.y=mod(p.y+uTime*(.05+seed.x*.12)+7.5,13.)-7.5; p.x+=sin(uTime*.25+seed.y*6.3)*.35;
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*(1.+seed.z*2.6)*22./-mv.z;
      vA=uA*(.06+.4*exp(-dot(p.xy,p.xy)*.03))*(.5+.5*sin(uTime*(.6+seed.w)+seed.x*9.)); }`));
  scene.add(dust);
  const moteU = { uTime: ringU.uTime, uUv: uvU.uUv, uPx: dustU.uPx, uCol: { value: new THREE.Color(.7, .5, 1) } };
  unit.add(points(130, v => v.set(CX + (rnd() - .5) * 6, (rnd() - .5) * 1.4, 1.3 + rnd() * .5), ptsMat(moteU, `attribute vec4 seed; uniform float uTime,uUv,uPx; varying float vA;
    void main(){ vec3 p=position; p.y=mod(p.y+uTime*(.18+seed.x*.3)+.75,1.5)-.75;
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*(1.5+seed.z*3.)*22./-mv.z; vA=uUv*(.4+.6*sin(uTime*3.+seed.w*20.))*.9; }`)));

  /* intro: sparks spiral into the advancing front of the ring, then a shockwave */
  const sparkU = { uTime: ringU.uTime, uFill: ringU.uFill, uA: { value: 0 }, uPx: dustU.uPx, uCol: { value: new THREE.Color(.25, .75, 1) } };
  const sparks = points(900, v => v.set(0, 0, 0), ptsMat(sparkU, `attribute vec4 seed; uniform float uTime,uFill,uA,uPx; varying float vA;
    void main(){ float t=fract(seed.x+uTime*(.45+seed.y*.5)); float e=t*t;
      float head=uFill*6.2831853;
      vec3 end=vec3(sin(head),cos(head),0.)*.66;
      float a=head-(1.-e)*(2.2+seed.z*3.5); float r=.66+(1.-e)*(.35+seed.w*1.9);
      vec3 p=vec3(sin(a)*r,cos(a)*r,(1.-e)*(seed.y-.35)*2.2+.08);
      p=mix(p,end+vec3(0.,0.,.08),smoothstep(.82,1.,t));
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*(1.+seed.z*2.2)*(14.+e*14.)/-mv.z; vA=uA*smoothstep(0.,.2,t)*(.25+e); }`));
  sparks.position.copy(RING_AT); sparks.renderOrder = 8; unit.add(sparks);
  const waveU = { uW: { value: 0 } };
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShaderMaterial({
    uniforms: waveU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uW; varying vec2 vP; void main(){ float r=length(vP); float R=.66+uW*7.; float R2=.66+max(0.,uW-.1)*6.2;
      float g=exp(-pow((r-R)*(5.-uW*3.),2.))*(1.-uW)*(1.-uW)*step(.001,uW);
      float g2=exp(-pow((r-R2)*(7.-uW*4.),2.))*pow(1.-uW,3.)*step(.1,uW);
      float fl=exp(-r*1.6)*exp(-uW*7.)*step(.001,uW);
      float st=exp(-abs(vP.y)*26.)*exp(-abs(vP.x)*.32)*exp(-uW*5.5)*smoothstep(8.,5.,abs(vP.x))*step(.001,uW);
      gl_FragColor=vec4(vec3(.15,.6,1.)*(g*.75+g2*.5)+vec3(.5,.8,1.)*fl*.3+vec3(.55,.9,1.)*st*.5,1.); }`
  }));
  wave.position.copy(RING_AT); wave.renderOrder = 9; unit.add(wave);

  /* ---------- post ---------- */
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  /* depth of field: the unit stays sharp, the wall behind it softens (switched off on slower devices) */
  const bokeh = new BokehPass(scene, camera, { focus: 18, aperture: .0021, maxblur: .0085 }); composer.addPass(bokeh);
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .34, .5, 1.05); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vU; void main(){vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vU; ${NOISE}
    void main(){ vec2 d=vU-.5; vec3 c=texture2D(tDiffuse,vU).rgb;
      c*=mix(1.,.5,smoothstep(.34,.82,length(d*vec2(1.05,1.))));
      c+=(h(vU*vec2(1913.,1087.)+fract(uTime))-.5)*.022;
      gl_FragColor=vec4(c,1.); }`
  });
  composer.addPass(grade);

  const phone = Math.min(screen.width, screen.height) < 600;
  let W = 1, H = 1, ratio = Math.min(window.devicePixelRatio || 1, phone ? 1.25 : 1.35);
  function resize(w, h) {
    W = w; H = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h); bloom.setSize(w * ratio * .5, h * ratio * .5);
    dustU.uPx.value = ratio * h / 900;
  }
  /* three tiers: 0 everything, 1 no depth of field, 2 also no refraction, lower resolution and lighter shadows */
  let level = 0;
  function setQuality(l) {
    if (l <= level && l !== 0) return;
    level = l; bokeh.enabled = l < 1;
    if (l >= 1) [composer.renderTarget1, composer.renderTarget2].forEach(t => { if (t.samples !== 2) { t.samples = 2; t.dispose(); } });
    if (l >= 1) { ratio = Math.min(ratio, 1.25); key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null; }
    if (l >= 2) { ratio = 1; coverMat.transmission = 0; coverMat.opacity = .92; key.shadow.mapSize.set(768, 768); }
    resize(W, H);
  }
  const lowerQuality = () => { if (level < 2) setQuality(level + 1); return level; };

  /* ---------- apply a full scene description ---------- */
  const dir = new THREE.Vector3(), tgt = new THREE.Vector3(), ringWorld = new THREE.Vector3();
  let wasSolidPods = false, lastT = 0;
  function apply(s, time, hover) {
    ringU.uTime.value = time; grade.uniforms.uTime.value = time;
    let dtf = (time - lastT) * 60; if (!(dtf > 0 && dtf < 6)) dtf = 1; lastT = time;   /* frame-rate independent easing (60, 120 or 144 Hz look the same) */
    /* camera: frame a box of fitW x fitH whatever the screen shape */
    camera.aspect = W / H;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(s.fitH / 2 / tan, s.fitW / 2 / tan / camera.aspect);
    tgt.set(s.tx, s.ty, s.tz);
    dir.set(Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch));
    camera.position.copy(tgt).addScaledVector(dir, dist); camera.lookAt(tgt);
    /* a tight clip range keeps the depth-of-field depth map precise (a 0.1 to 200 range wrecks it) */
    camera.near = Math.max(.5, dist - 7); camera.far = dist * 3 + 20;
    camera.setViewOffset(W, H, -s.sx * W, -s.sy * H, W, H);

    const L = s.lights, uv = s.uv, x = s.xray, open = s.lid;
    hemi.intensity = .22 * L; key.intensity = 1.05 * L * (1 - uv * .55); fill.intensity = .45 * L;
    scene.environmentIntensity = .03 + .4 * L * (1 - uv * .45);
    warmL.intensity = 3.2 * s.warm; warmR.intensity = 2.4 * s.warm; warmTop.intensity = 2 * s.warm;
    spillU.uWarm.value = s.warm * (1 - uv * .6); spillU.uUv.value = uv;
    stripMat.color.setRGB(1.45 * s.warm + .02, .72 * s.warm + .015, .27 * s.warm + .012);
    ledMat.color.setRGB(.05 + 1.15 * s.warm * (1 - uv), .045 + .95 * s.warm * (1 - uv), .04 + .65 * s.warm * (1 - uv));
    uvMat.color.setRGB(.012 + .8 * uv, .008 + .3 * uv, .03 + 2.2 * uv);
    const pulse = .85 + .15 * Math.sin(time * 5.2);
    uvLightA.intensity = uvLightB.intensity = 4 * uv * pulse; uvU.uUv.value = uv;
    podMat.emissiveIntensity = .3 * s.warm * (1 - uv) + .28 * uv; podMat.emissive.setRGB(lerp(1, .42, uv), lerp(.72, .2, uv), lerp(.43, 1, uv));

    ringU.uFill.value = s.fill; ringU.uPower.value = s.ringPower; ringU.uCycle.value = s.cycle;
    const ex = smooth(s.explode);
    const lidVis = 1 - smooth(open * 3.5);
    lidRing.pipeMat.uniforms.uOpacity.value = lidRing.haloMat.uniforms.uOpacity.value = lidVis;
    lidRing.g.visible = lidVis > .01;
    moduleRing.pipeMat.uniforms.uOpacity.value = moduleRing.haloMat.uniforms.uOpacity.value = Math.max(smooth(open * 3.5), smooth(ex * 2.5));
    moduleRing.g.visible = open > .005 || ex > .005;
    ringLight.intensity = 2 * s.ringPower * Math.min(1, s.fill + .15);

    /* cover: swings up on its hinge, turns to glass for the x-ray view, lifts away when exploded */
    lid.rotation.x = -smooth(open) * 2.2;
    lid.position.set(PIVOT.x - ex * .5, PIVOT.y + ex * 3.0, PIVOT.z + ex * 3.0);
    coverMat.opacity = coverMat.transmission ? 1 - .8 * x : .92 - .72 * x;
    if (coverMat.transmission) coverMat.transmission = .42 * (1 - x) + .02;
    coverMat.emissiveIntensity = .78 * s.warm * (1 - x) * (1 - smooth(open) * .8);
    coverMat.depthWrite = x < .2;
    seamMat.opacity = 1 - .8 * x; markMat.opacity = .88 * (1 - .75 * x) * Math.max(.15, L); lidEdgeMat.opacity = .7 * x;
    lidEdgeMat.visible = x > .01;
    lidRing.solid.forEach(o => o.visible = x < .5);
    const solidPods = open < .05 && x < .3 && ex < .05;
    if (solidPods !== wasSolidPods) { podMat.transparent = !solidPods; podMat.needsUpdate = true; wasSolidPods = solidPods; }

    chamber.position.z = ex * 1.15; pods.position.z = ex * 3.0; pods.position.y = -ex * .15;
    moduleG.position.set(ex * 1.15, 0, ex * 1.7); tray.position.z = -ex * .1;

    brushes.forEach((b, i) => {
      const k = smooth(s.brush[i]), take = i === 2 ? smooth(s.take) : 0;
      const isHover = hover.index === i ? 1 : 0;
      b.lift += ((isHover * .24 + (hover.picked === i ? .62 : 0)) - b.lift) * (1 - Math.pow(.88, dtf));
      const near = hover.index >= 0 && Math.abs(hover.index - i) === 1 ? (i - hover.index) * .045 : 0;
      b.tilt += (near - b.tilt) * (1 - Math.pow(.9, dtf));
      const sway = Math.sin(time * (.9 + i * .07) + i * 1.9) * .008 * s.sway;
      b.g.position.set(SLOTS[i], -.72 - (1 - k) * 9 + b.lift - take * .72, 1.3 + take * .7);
      b.g.rotation.set(take * -.08, take * .5, b.tilt + sway + take * .05);
      b.g.visible = s.brush[i] > .002 && ex < .02;
    });

    sparkU.uA.value = s.spark; sparks.visible = s.spark > .01;
    waveU.uW.value = s.wave; wave.visible = s.wave > .001 && s.wave < .999;
    dustU.uA.value = L;
    bloom.strength = .34 + .2 * uv + s.flash * .35;
    shadowU.uA.value = 1 - ex;
    if (bokeh.enabled) {
      /* focus on the front of the unit; the closer the camera, the shallower the field */
      bokeh.uniforms.focus.value = camera.position.distanceTo(tgt) - .5;
      bokeh.uniforms.aperture.value = .0015 * clamp(12.5 / s.fitW, 1, 3.4);
    }
  }

  const qParam = /[?&]q=([0-2])/.exec(location.search);
  const weak = phone || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  setQuality(qParam ? +qParam[1] : weak ? 1 : 0);

  const NOHOVER = { index: -1, picked: -1 };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v = new THREE.Vector3();
  return {
    resize, apply, lowerQuality, camera, setQuality,
    /* render each state once so every shader, texture and render target exists before the user sees anything */
    warm(list) { list.forEach(st => { apply(st, 0, NOHOVER); composer.render(); }); },
    /* average milliseconds per frame for a state, measured to the end of the GPU work */
    bench(st) {
      apply(st, 0, NOHOVER); composer.render(); composer.render();
      const gl = renderer.getContext(); gl.finish(); const t0 = performance.now();
      for (let i = 0; i < 4; i++) { apply(st, 1 + i * .016, NOHOVER); composer.render(); gl.finish(); }
      return (performance.now() - t0) / 4;
    }, get level() { return level; },
    render: () => composer.render(),
    /* which brush or ring is under the pointer */
    pick(x, y) {
      ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(brushes.filter(b => b.g.visible).map(b => b.hit), false)[0];
      if (h) return { brush: h.object.userData.brush };
      ringWorld.copy(RING_AT);
      return ray.ray.distanceToPoint(ringWorld) < .85 ? { ring: true } : null;
    },
    project(x, y, z) { v.set(x, y, z).project(camera); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; }
  };
}

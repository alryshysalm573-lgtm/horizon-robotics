// أجزاء مشهد الطاولة: الطريق وروبوت يتبع الخط وكرسي ومصباح. نماذج توضيحية، لا تمثّل روبوت الفريق نفسه.
// الوحدة واحدة في الملفين: x عرض الطاولة، وy فوق سطحها، وz نحو الناظر
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Euler, ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Quaternion, ShaderMaterial, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- الطريق ---------- */
export interface Pose { x: number; z: number; /** الاتجاه: 0 نحو العمق */ a: number; /** ما دارته كل عجلة، بوحدة المسافة */ l: number; r: number }
/** نصف المسافة بين العجلتين */
const TRACK = 0.72;

/** قلم يمشي على السطح: مستقيم، أو قوس، أو دوران في المكان. يحفظ موضعه واتجاهه وما دارته العجلتان */
export function pen(x: number, z: number, a = 0) {
  let l = 0, r = 0, far = 0;
  const path: (Pose & { far: number })[] = [], put = () => path.push({ x, z, a, l, r, far });
  put();
  const me = {
    path,
    run(d: number) { const n = Math.ceil(d / 0.12); for (let i = 0; i < n; i++) { x += (Math.sin(a) * d) / n; z -= (Math.cos(a) * d) / n; l += d / n; r += d / n; far += d / n; put(); } return me; },
    bend(R: number, turn: number) { const n = Math.ceil((Math.abs(turn) * Math.max(R, 0.6)) / 0.09), q = turn / n, d = Math.abs(q) * R; for (let i = 0; i < n; i++) { a += q / 2; x += Math.sin(a) * d; z -= Math.cos(a) * d; a += q / 2; l += d + q * TRACK; r += d - q * TRACK; far += d || Math.abs(q) * 0.62; put(); } return me; },
    /** انتقال إلى خط موازٍ بقوسين متماسين */
    sway(dx: number, dz: number) { const w = Math.abs(dx), q = 2 * Math.atan(w / dz) * Math.sign(dx) * Math.sign(Math.cos(a)), R = (w * w + dz * dz) / (4 * w); return me.bend(R, q).bend(R, -q); },
    here: () => path.length - 1,
  };
  return me;
}

type Dot = { x: number; z: number; a: number; far: number };
const strip = (pos: number[], a: Dot, b: Dot, w: number, y: number) => {
  const side = (p: Dot, k: number) => [p.x + Math.cos(p.a) * w * 0.5 * k, y, p.z + Math.sin(p.a) * w * 0.5 * k], [a0, a1, b0, b1] = [side(a, -1), side(a, 1), side(b, -1), side(b, 1)];
  pos.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
};
/** شريط على السطح يتبع المسار. dash: أطوال متعاقبة، مرسوم ثم فراغ */
export function ribbon(path: Dot[], w: number, y: number, dash?: number[]) {
  const pos: number[] = [], total = path.at(-1).far, base = path[0].far, at = (d: number) => { let i = 1; while (i < path.length - 1 && path[i].far < d) i++; const a = path[i - 1], b = path[i], f = (d - a.far) / (b.far - a.far || 1); return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, a: a.a + (b.a - a.a) * f, far: d }; };
  if (!dash) for (let i = 1; i < path.length; i++) strip(pos, path[i - 1], path[i], w, y);
  else for (let d = base, k = 0; d < total; d += dash[k++ % dash.length]) {
    if (k % 2) continue;
    const end = Math.min(total, d + dash[k % dash.length]), inner = path.filter((p) => p.far > d + 1e-4 && p.far < end - 1e-4), all = [at(d), ...inner, at(end)];
    for (let i = 1; i < all.length; i++) strip(pos, all[i - 1], all[i], w, y);
  }
  return plane(pos);
}
export function plane(pos: number[]) {
  const g = new BufferGeometry(), up = new Float32Array(pos.length); for (let i = 1; i < up.length; i += 3) up[i] = 1;
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(up, 3));
  return g;
}
/** خط مستقيم على السطح بين نقطتين */
export const straight = (x0: number, z0: number, x1: number, z1: number): Dot[] => { const a = Math.atan2(x1 - x0, z0 - z1), d = Math.hypot(x1 - x0, z1 - z0); return [{ x: x0, z: z0, a, far: 0 }, { x: x1, z: z1, a, far: d }]; };
export const DASH = [0.62, 0.14, 0.12, 0.14];
/** مربع بداية: أربعة خطوط على السطح */
export const square = (x: number, z: number, w: number, d: number, ink: number, y: number, dash?: number[]) => {
  const a = x - w / 2, b = x + w / 2, n = z + d / 2, f = z - d / 2, e = ink / 2;
  return mergeGeometries([[a - e, n, b + e, n], [b, n, b, f], [b + e, f, a - e, f], [a, f, a, n]].map(([p, q, r, s]) => ribbon(straight(p, q, r, s), ink, y, dash)));
};

/* ---------- النمذجة ---------- */
const M = new Matrix4(), one = new Vector3(1, 1, 1);
type Look = Record<string, Material>;
/** يجمع الأشكال حسب مادتها، ثم شبكة واحدة لكل مادة */
const bag = () => {
  const all: Record<string, BufferGeometry[]> = {};
  return {
    add(key: string, g: BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv');
      n.applyMatrix4(M.compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), one)); (all[key] ??= []).push(n);
    },
    into(to: Group, look: Look) { for (const k in all) { const m = new Mesh(mergeGeometries(all[k]), look[k]); m.castShadow = m.receiveShadow = !(look[k] instanceof MeshBasicMaterial); to.add(m); } return to; },
  };
};
const rounded = (w: number, l: number, r: number) => {
  const s = new Shape(), x = w / 2, y = l / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};
/** لوح بزوايا مدوّرة وحافة مشطوفة، قاعه عند 0 */
const slab = (w: number, l: number, r: number, h: number, soft = 0.02) => { const g = new ExtrudeGeometry(rounded(w - soft * 2, l - soft * 2, Math.max(0.01, r - soft)), { depth: h - soft * 2, bevelEnabled: soft > 0, bevelThickness: soft, bevelSize: soft, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, soft); g.rotateX(-Math.PI / 2); return g; };
const rod = (a: number[], b: number[], ra: number, rb: number, n = 12) => { const p = new Vector3(...a), q = new Vector3(...b), d = q.clone().sub(p), g = new CylinderGeometry(rb, ra, d.length(), n); g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
const wireOf = (pts: number[][], r: number) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), 14, r, 6);

/** روبوت صغير يتبع الخط: عجلتان، وعينان، وشريط حساسات، ومصباح. وجهه نحو z السالب، ونقطة أصله بين العجلتين */
export function robot() {
  const root = new Group(), b = bag(), lamp = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), std = (color: string, roughness = 0.6) => new MeshStandardMaterial({ color, roughness });
  const look: Look = { white: std('#d3d6de', 0.42), dark: std('#262a35', 0.55), metal: std('#a9b0bc', 0.35), mark: new MeshStandardMaterial({ color: '#67e8f9', emissive: '#22b8d6', emissiveIntensity: 0.55, roughness: 0.4 }), black: std('#0c0d11', 0.4), glint: new MeshBasicMaterial({ color: '#ffffff' }), lamp };
  // الهيكل، وعلى ظهره نجمة هورايزون الرباعية
  b.add('dark', slab(1.12, 1.66, 0.16, 0.08, 0.015), 0, 0.28, -0.44);
  b.add('white', slab(0.94, 1.14, 0.17, 0.4, 0.055), 0, 0.36, -0.3);
  const t = new Shape(); [[0, 0.5], [0.075, 0.075], [0.36, 0], [0.075, -0.075], [0, -0.5], [-0.075, -0.075], [-0.36, 0], [-0.075, 0.075]].forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y)));
  const star = new ExtrudeGeometry(t, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }); star.rotateX(-Math.PI / 2); b.add('mark', star, 0, 0.758, -0.28);
  b.add('dark', slab(0.74, 0.3, 0.06, 0.24, 0.03), 0, 0.36, 0.22); // البطارية
  for (const s of [-1, 1]) b.add('metal', new BoxGeometry(0.32, 0.2, 0.26), s * 0.42, 0.42, 0);
  // الرأس: عينان كحساس المسافة في روبوتات التعليم
  b.add('dark', slab(0.98, 0.44, 0.09, 0.07, 0.015), 0, 0.74, -0.9, -Math.PI / 2 - 0.1);
  for (const s of [-1, 1]) {
    const x = s * 0.25, g = new CylinderGeometry(0.175, 0.175, 0.2, 28); b.add('metal', g, x, 0.75, -1.06, Math.PI / 2 - 0.1);
    b.add('black', new CylinderGeometry(0.135, 0.135, 0.03, 24), x, 0.761, -1.162, Math.PI / 2 - 0.1);
    b.add('glint', new CylinderGeometry(0.034, 0.034, 0.01, 12), x + 0.045, 0.81, -1.184, Math.PI / 2 - 0.1);
  }
  // شريط الحساسات أمام الهيكل قريباً من الأرض
  b.add('dark', slab(1.22, 0.24, 0.05, 0.07, 0.012), 0, 0.09, -1.34);
  for (const s of [-1, 1]) b.add('metal', rod([s * 0.36, 0.15, -1.34], [s * 0.36, 0.31, -1.12], 0.028, 0.028, 8));
  for (let i = -2; i <= 2; i++) b.add('lamp', new BoxGeometry(0.09, 0.022, 0.06), i * 0.24, 0.17, -1.36);
  b.add('mark', wireOf([[-0.12, 0.16, -1.3], [-0.16, 0.3, -1.26], [-0.2, 0.36, -1.12], [-0.2, 0.42, -0.9]], 0.018)); b.add('white', wireOf([[-0.02, 0.16, -1.3], [-0.04, 0.34, -1.28], [-0.1, 0.4, -1.12], [-0.12, 0.44, -0.9]], 0.018));
  b.add('metal', new SphereGeometry(0.1, 14, 10), 0, 0.1, -0.98);
  // المصباح على سارية
  b.add('metal', new CylinderGeometry(0.02, 0.02, 0.36, 8), 0.27, 0.9, 0.06); b.add('lamp', new SphereGeometry(0.082, 16, 12), 0.27, 1.13, 0.06);
  b.into(root, look);
  const tire = [[0.27, -0.085], [0.385, -0.1], [0.415, -0.075], [0.425, 0], [0.415, 0.075], [0.385, 0.1], [0.27, 0.085]].map(([r, y]) => new Vector2(r, y));
  const wheels = [-1, 1].map((s) => {
    const g = new Group(), w = bag(), out = 0.074;
    w.add('black', new LatheGeometry(tire, 40)); w.add('white', new CylinderGeometry(0.275, 0.275, 0.15, 32));
    for (let i = 0; i < 5; i++) { const q = (i / 5) * Math.PI * 2; w.add('dark', new CylinderGeometry(0.062, 0.062, 0.012, 14), Math.cos(q) * 0.165, out, Math.sin(q) * 0.165); }
    w.add('mark', new CylinderGeometry(0.055, 0.055, 0.05, 16), 0, out, 0);
    const axle = new Group(); w.into(axle, look); axle.rotation.z = -s * (Math.PI / 2); g.add(axle);
    g.position.set(s * TRACK, 0.425, 0); root.add(g);
    return g;
  });
  const white = new Color('#fff4e2'), red = new Color('#ff4fb0');
  return {
    root,
    set(p: Pose) { root.position.set(p.x, 0, p.z); root.rotation.y = -p.a; wheels[0].rotation.x = -p.l / 0.425; wheels[1].rotation.x = -p.r / 0.425; },
    /** 0 أبيض: الطريق أمامه. 1 وردي: لا طريق */
    light(stop: number) { lamp.color.lerpColors(white, red, stop); return lamp.color; },
    /** حدوده في وضع المخطط */
    edges: [
      ...[[-0.56, 0.28, 0.39, 0.56, 0.36, -1.27], [-0.47, 0.36, 0.27, 0.47, 0.76, -0.87], [-0.61, 0.09, -1.22, 0.61, 0.16, -1.46], [-0.49, 0.52, -0.87, 0.49, 0.96, -0.95]].flatMap(([a, b2, c, d, e, f]) => crate(a, b2, f, d, e, c)),
      ...[-0.82, -0.62, 0.62, 0.82].flatMap((x) => Array.from({ length: 20 }, (_, i) => [i, i + 1].map((k) => [x, 0.425 + Math.sin((k * Math.PI) / 10) * 0.425, Math.cos((k * Math.PI) / 10) * 0.425]))),
      ...[-0.25, 0.25].flatMap((x) => Array.from({ length: 14 }, (_, i) => [i, i + 1].map((k) => [x + Math.cos((k * Math.PI) / 7) * 0.175, 0.76 + Math.sin((k * Math.PI) / 7) * 0.175, -1.17]))),
    ],
  };
}
/** أضلاع صندوق، لوضع المخطط */
export const crate = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => [a, b].map((i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]));

/** كرسي خشبي بسيط، وجهه نحو z الموجب */
export function chair() {
  const g = new Group(), b = bag(), w = 0.5, legs: number[][][] = [];
  b.add('wood', slab(1.16, 1.1, 0.16, 0.1, 0.03), 0, 1.06, 0.02);
  for (const s of [-1, 1]) {
    for (const [p, q, r0, r1] of [[[s * w * 1.02, 0, 0.5], [s * w * 0.88, 1.08, 0.42], 0.042, 0.062], [[s * w * 0.98, 0, -0.62], [s * w * 0.86, 1.1, -0.46], 0.042, 0.06], [[s * w * 0.86, 1.08, -0.46], [s * w * 0.9, 2.46, -0.74], 0.06, 0.042]] as [number[], number[], number, number][]) { b.add('wood', rod(p, q, r0, r1)); legs.push([p, q]); }
    b.add('wood', new SphereGeometry(0.043, 12, 8), s * w * 0.9, 2.46, -0.74);
    b.add('wood', rod([s * w * 0.95, 0.46, 0.46], [s * w * 0.93, 0.46, -0.55], 0.03, 0.03, 8));
  }
  b.add('wood', rod([-w * 0.95, 0.62, 0.46], [w * 0.95, 0.62, 0.46], 0.03, 0.03, 8));
  // مساند الظهر مقوّسة قليلاً إلى الخلف
  const arc = (h: number) => { const s = new Shape(), R = 1.5, half = 0.31, at = (r: number, q: number): [number, number] => [Math.sin(q) * r, R * Math.cos(half) - Math.cos(q) * r]; for (let i = 0; i <= 10; i++) { const p = at(R, -half + (i / 10) * half * 2); i ? s.lineTo(...p) : s.moveTo(...p); } for (let i = 10; i >= 0; i--) s.lineTo(...at(R + 0.05, -half + (i / 10) * half * 2)); const e = new ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); e.rotateX(-Math.PI / 2); return e; };
  for (const [y, h] of [[1.5, 0.17], [1.82, 0.17], [2.12, 0.27]]) b.add('wood', arc(h), 0, y, -0.46 - (y - 1.08) * 0.2 - 0.03, -0.2);
  b.into(g, { wood: new MeshStandardMaterial({ color: '#d9b88a', roughness: 0.62 }) });
  return { root: g, edges: [...legs, ...crate(-0.58, 1.06, -0.52, 0.58, 1.16, 0.56), ...[1.5, 1.82, 2.12].flatMap((y) => crate(-0.45, y, -0.62 - (y - 1.08) * 0.2, 0.45, y + 0.2, -0.56 - (y - 1.08) * 0.2))] };
}

/** مصباح معلّق ومخروط ضوئه. فتحته عند نقطة أصله */
export function pendant(reach: number, spread: number) {
  const g = new Group(), dome = [[0.07, 0.6], [0.1, 0.5], [0.2, 0.47], [0.5, 0.33], [0.7, 0.12], [0.74, 0]].map(([r, y]) => new Vector2(r, y));
  const shell = new Mesh(new LatheGeometry(dome, 40), new MeshStandardMaterial({ color: '#23262f', roughness: 0.5, side: DoubleSide })), inside = new Mesh(new LatheGeometry(dome.map((p) => new Vector2(p.x * 0.97, p.y * 0.97)), 40), new MeshBasicMaterial({ color: '#ffdca6', side: BackSide, toneMapped: false }));
  const bulb = new Mesh(new SphereGeometry(0.17, 18, 12), new MeshBasicMaterial({ color: '#fff6e4', toneMapped: false })), cord = new Mesh(new CylinderGeometry(0.018, 0.018, 14, 6), new MeshStandardMaterial({ color: '#3a3e4a' }));
  bulb.position.y = 0.12; cord.position.y = 7.55;
  const air = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { power: { value: 0.1 } },
    vertexShader: 'varying vec3 n,v;varying float h;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;h=uv.y;gl_Position=projectionMatrix*p;}',
    // حافة المخروط تتلاشى، وضوؤه يخفّ كلما نزل. الضجيج الخفيف يمنع تدرّج الألوان المكسّر
    fragmentShader: 'uniform float power;varying vec3 n,v;varying float h;void main(){float e=abs(dot(normalize(n),normalize(v))),a=pow(e,1.5)*mix(.12,1.,h*h)*power;a+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255.;gl_FragColor=vec4(1.,.9,.74,max(a,0.));}',
  });
  const cone = new Mesh(new CylinderGeometry(0.72, spread, reach, 56, 1, true), air); cone.position.y = -reach / 2; cone.renderOrder = 8;
  g.add(shell, inside, bulb, cord, cone);
  return { root: g, air, bulb: bulb.material, inside: inside.material };
}

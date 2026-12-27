// طاولة منافسة، وخطها مسيرة الفريق. وجهها المقطوع أربع طبقات، ثم تنقطع قبل كريت: هناك ينقص تمويل السفر.
// x عرض الطاولة، وسطحها عند y=0، وطولها نحو z السالب من الوجه المقطوع. s: من أي جهة تبدأ القراءة (1 اليمين للعربية، و-1 اليسار للإنجليزية)
import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Plane, PlaneGeometry, Raycaster, ShaderMaterial, SpotLight, Vector2, Vector3, type Object3D } from 'three';
import { board, clamp, createKit, mix, soft } from './kit';
import { chair, crate, DASH, pen, pendant, ribbon, robot, square, straight, type Pose } from './table.parts';
import type { Piece } from './stage';

const HALF = 4, L = 15, GAP = 3.2, FAR = 7.4, MAT = 0.1, LAYER = 0.52, SEAM = 0.07, DEEP = MAT + 4 * (LAYER + SEAM), END = -L - GAP, FOV = 34, PLAN = '#c084fc', WIN = '#67e8f9';
/** المحطات على الطريق: البداية، والفوز، والدعوة، والحافة، والفوز الثاني */
const LANE = 1.7, AXLE = 0.5, EDGE = -L + 1.5, NEW = [2.35, -8.8], HOME = -20.5;
/** خطوط الموقع نفسها: Reem Kufi للعربية وInter للإنجليزية */
const FONTS = { ar: '"Reem Kufi", "IBM Plex Sans Arabic", sans-serif', en: 'Inter, system-ui, sans-serif' };

/* اللقطات: ما تنظر إليه الكاميرا (x, y, z)، ثم دورانها وارتفاعها بالدرجات، ثم نصف ما يجب أن يظهر طولاً وعرضاً */
type Shot = [number, number, number, number, number, number, number];
const ROAD: Shot[] = [[0, -0.35, -7, 0, 26.5, 7.8, 5.7], [0.1, 0.4, -11, 0, 25, 6, 4.8], [-0.1, 0.6, -14.6, 0, 22, 5.6, 4.6], [0, 0.9, -17.2, 0, 19.5, 5.3, 4.6], [0.75, 0.6, -12.4, -9, 21, 5.2, 4.9]];
const PIECE: Shot = [0, -0.3, -16.8, 20, 27, 4.7, 4.6], OVER: Shot = [-0.75, 0.75, -21, -13, 19, 3.6, 3.6], SIDE: Shot = [1.3, -0.8, -0.2, 14, 10, 2.5, 3.2];

export interface Table extends Piece {
  /** مكان الروبوت: من 0 إلى 4، محطة بعد محطة. fast: يتبع الإصبع */
  go(t: number, fast?: boolean): void; where(): number;
  /** ما تنظر إليه الكاميرا: الطريق، أو الفراغ، أو طبقة من الأربع */
  look(at: 'road' | 'gap' | number): void;
  /** القطعة الناقصة في مكانها، فيعبر الروبوت */
  bridge(on: boolean): void;
  /** أثناء السحب تثبت الكاميرا، فيبقى ما تحت الإصبع تحته */
  hold(on: boolean): void;
  /** أقرب مكان على الطريق إلى نقطة على الشاشة */
  hit(x: number, y: number): number;
  /** ما تحت الضغطة: محطة، أو الفراغ، أو طبقة */
  pick(x: number, y: number): number | 'gap' | { layer: number } | null;
  /** طرف الطبقة على الشاشة */
  layer(i: number): [number, number];
}
/** next: ما يُكتب بعد الفراغ حين توضع القطعة، بدل اسم الرحلة التي فاتت */
export interface TableText { layers: string[]; marks: [string, string][]; next: string[] }

export async function createTable(o: { level: number; s: 1 | -1; text: TableText }): Promise<Table> {
  const { s, text } = o, FONT = s > 0 ? FONTS.ar : FONTS.en, all = [...text.layers, ...text.marks.flat(), ...text.next].join(' ');
  await document.fonts.load(`700 70px ${FONT}`, all).catch(() => {}); // إن تعذر الخط فخط الجهاز
  const K = createKit({ level: o.level, fov: FOV, planes: [new Plane(new Vector3(0, 0, -1), 99)] }), { scene, cam } = K; // القطع هنا ثابت، فوجوهه مرسومة في أماكنها

  /* ---------- الطريق ---------- */
  const way = pen(s * LANE, -1.9 + AXLE), at0: number[] = [0], stop = () => at0.push(way.here());
  way.run(3 - 1.9 + AXLE).sway(-2 * LANE * s, 3.4).run(0.6); stop();
  way.run(0.6).sway(LANE * s, 2.6).run(1.1); stop();
  way.run(-EDGE - 11.3); stop();
  way.bend(0, Math.PI * s).run(0.45).sway(NEW[0] * s, 2.4).run(0.95); stop();
  const over = pen(0, EDGE); over.run(EDGE - HOME - AXLE);
  /** الموضع عند t، بالتناسب مع المسافة داخل كل مرحلة */
  const times = way.path.map((p, i) => { let k = 0; while (k < 3 && i > at0[k + 1]) k++; const a = way.path[at0[k]].far, b = way.path[at0[k + 1]].far; return k + (p.far - a) / (b - a); });
  const lerp = (a: Pose, b: Pose, f: number): Pose => ({ x: mix(a.x, b.x, f), z: mix(a.z, b.z, f), a: mix(a.a, b.a, f), l: mix(a.l, b.l, f), r: mix(a.r, b.r, f) });
  const place = (t: number) => { let i = 1; while (i < times.length - 1 && times[i] < t) i++; return lerp(way.path[i - 1], way.path[i], clamp((t - times[i - 1]) / (times[i] - times[i - 1] || 1))); };
  const cross = (u: number): Pose => { const e = way.path[at0[3]], d = over.path.at(-1), f = lerp(over.path[0], d, u); return { ...f, l: e.l + f.l, r: e.r + f.r }; };

  await K.rest();
  /* ---------- الجسم ---------- */
  const y = (i: number) => -MAT - SEAM - i * (LAYER + SEAM), body = (key: (i: number) => string, z0: number, z1: number, line: boolean) => {
    for (let i = 0; i < 4; i++) K.box(key(i), -HALF, HALF, y(i) - LAYER, y(i), z1, z0, line);
  };
  const top = (mat: string, rail: string, z0: number, z1: number) => { K.box(mat, -HALF, HALF, -MAT, 0, z1, z0, true); for (const k of [-1, 1]) K.box(rail, k < 0 ? -HALF - 0.17 : HALF, k < 0 ? -HALF : HALF + 0.17, -MAT, 0.24, z1, z0, true); };
  body((i) => `layer${i}`, 0, -L, true); top('mat', 'rail', 0, -L);
  body(() => 'under', END, END - FAR, true); top('mat', 'rail', END, END - FAR); K.box('rail', -HALF - 0.17, HALF + 0.17, -MAT, 0.24, END - FAR - 0.17, END - FAR);
  body(() => 'slab', -L, END, false); top('slabMat', 'slabRail', -L, END);
  for (const z of [-1.9, -L + 1.2, END - 1.4, END - FAR + 0.8]) for (const x of [-3.3, 3.3]) K.box('leg', x - 0.17, x + 0.17, -DEEP - 6, -DEEP, z - 0.17, z + 0.17);
  const wood = '#2c1a66', { made, face } = K.build({ mat: { color: '#1d2437', roughness: 0.94 }, slabMat: { color: '#1d2437', roughness: 0.94 }, rail: { color: '#cfd3da', roughness: 0.5 }, slabRail: { color: '#cfd3da', roughness: 0.5 }, under: { color: wood }, slab: { color: wood }, leg: { color: '#8d93a3' }, ...Object.fromEntries([0, 1, 2, 3].map((i) => [`layer${i}`, { color: wood }])) });
  face.visible = false;
  // شبكة خفيفة مطبوعة على السطح
  for (const m of [made.mat, made.slabMat]) m.material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vG;\nvoid main() { vG=position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec2 vG;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\nvec2 gw=fwidth(vG),gl=abs(fract(vG-.5)-.5)/gw;float gn=(1.-min(min(gl.x,gl.y),1.))*smoothstep(.34,.06,max(gw.x,gw.y));diffuseColor.rgb+=vec3(.045,.05,.07)*gn;');
  };

  // الأرجل تغيب في العتمة
  made.leg.material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vY;\nvoid main() { vY=position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vY;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=smoothstep(-7.5,-2.4,vY);');
  };

  await K.rest();
  /* ---------- وجه القطع: كل طبقة بخطوط تعاكس جارتها، كما تُرسم المواد المتجاورة ---------- */
  const gap = { value: 0.2 }, hatch = () => new ShaderMaterial({
    uniforms: { gap, power: { value: 1 } }, vertexShader: 'attribute float k;varying vec2 q;varying float d;void main(){q=position.xy;d=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float gap,power;varying vec2 q;varying float d;void main(){float t=(q.x*d+q.y)/gap,f=abs(fract(t)-.5),a=max(fwidth(t),1e-4);gl_FragColor=vec4(d==0.?vec3(.09,.1,.15):mix(vec3(.27,.15,.6),vec3(.72,.66,.98),smoothstep(.13+a,.13-a,f))*power,1.);}',
  });
  const quads = (list: number[][], skin = hatch()) => { // x0 x1 y0 y1 z واتجاه الخطوط
    const p: number[] = [], k: number[] = [], g = new BufferGeometry();
    for (const [x0, x1, y0, y1, z, d] of list) for (const [a, b] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) { p.push(a, b, z); k.push(d); }
    g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('k', new Float32BufferAttribute(k, 1));
    return new Mesh(g, skin);
  };
  const section = (z: number, layers = true) => [[-HALF, HALF, -MAT, 0, z, 0], ...(layers ? [0, 1, 2, 3].map((i) => [-HALF, HALF, y(i) - LAYER, y(i), z, i % 2 ? -1 : 1]) : []), ...[-1, 1].map((k) => [k < 0 ? -HALF - 0.17 : HALF, k < 0 ? -HALF : HALF + 0.17, -MAT, 0.24, z, 1])];
  const probe = document.createElement('canvas').getContext('2d');
  /** الطبقات الأربع: كل واحدة تخرج وحدها كدرج حين يُقرأ سطرها */
  const drawers = text.layers.map((name, i) => {
    const g = new Group(), front = quads([[-HALF, HALF, y(i) - LAYER, y(i), 0.004, i % 2 ? -1 : 1]]), R = o.level ? 120 : 190, size = 0.31;
    probe.font = `700 ${size * R}px ${FONT}`;
    const w = probe.measureText(name).width / R + 0.36;
    const map = board(Math.ceil(w * R), Math.ceil(LAYER * R), (c) => { c.fillStyle = '#4527a0'; c.fillRect(0, 0, w * R, LAYER * R); c.font = probe.font; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, (w * R) / 2, LAYER * R * 0.53); });
    const label = new Mesh(new PlaneGeometry(w, LAYER + 0.004), new MeshBasicMaterial({ map, toneMapped: false })); label.position.set(s * (HALF - 0.42 - w / 2), y(i) - LAYER / 2, 0.012);
    g.add(made[`layer${i}`], front, label); scene.add(g);
    return { g, front: front.material, label: label.material, out: 0, lit: 0.86 };
  });
  const ends = quads(section(0.004, false)), brink = quads(section(END + 0.004)); scene.add(ends, brink);
  const frame = K.frame(9.7, DEEP + 0.95, 1); frame.position.set(0, -DEEP / 2 - 0.16, 0.03); frame.ink.color.set(PLAN); frame.ink.transparent = true;

  await K.rest();
  /* ---------- ما طُبع على السطح ---------- */
  const paint = new MeshStandardMaterial({ color: '#f4f4f1', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), plan = () => new MeshBasicMaterial({ color: PLAN, toneMapped: false, transparent: true });
  const lay = (g: BufferGeometry, m: Mesh['material'], to: Object3D = scene) => { const x = new Mesh(g, m); x.receiveShadow = true; to.add(x); return x; };
  const INK = 0.24, YP = 0.004;
  lay(square(s * LANE, -1.9, 2.1, 2.2, 0.1, YP), paint);
  lay(ribbon(pen(s * LANE, -3).sway(-2 * LANE * s, 3.4).run(1.2).sway(LANE * s, 2.6).run(L - 10.2).path, INK, YP), paint);
  for (const [x, z] of [[-LANE * s, -7 - AXLE], [0, -11.3 - AXLE]]) lay(ribbon(straight(x - 0.55, z, x + 0.55, z), 0.13, YP), paint);
  lay(ribbon(straight(0, END, 0, HOME + 1.2), INK, YP), paint); lay(square(0, HOME, 2.1, 2.4, 0.1, YP), paint);
  // العودة: طريق مكتمل إلى الفوز الثاني، ومحطته بلون النجمة
  const won2 = new MeshBasicMaterial({ color: WIN, toneMapped: false, transparent: true }), route = pen(0, EDGE + 0.45, Math.PI * s).sway(NEW[0] * s, 2.4).run(0.6).path;
  lay(ribbon(route, INK, YP), paint); lay(square(s * NEW[0], NEW[1], 2, 2.6, 0.12, YP + 0.003), won2);
  /** كلمات على السطح، ممدودة في اتجاه النظر ككتابة الطرق. x طرف السطر الذي تبدأ منه القراءة، وz أقرب حافة */
  const print = (lines: [string, number][], x: number, z: number, wide: number, ink = '#fff') => {
    const k = 1.7, R = o.level ? 110 : 170, pad = 0.03 * R, max = wide * R - pad * 2;
    // كل سطر يقاس حبره الفعلي، فلا تلمس نقاط الياء ما تحتها
    let tall = pad; const rows = lines.map(([line, h]) => { let f = h * R; probe.font = `700 ${f}px ${FONT}`; const m = probe.measureText(line).width; if (m > max) f *= max / m; probe.font = `700 ${f}px ${FONT}`; const q = probe.measureText(line), y = tall + q.actualBoundingBoxAscent; tall = y + q.actualBoundingBoxDescent + 0.2 * R; return { line, font: probe.font, y }; }); tall = (tall - 0.2 * R + pad) / R;
    const map = board(Math.round(wide * R), Math.round(tall * R), (c) => {
      c.fillStyle = ink; c.direction = s > 0 ? 'rtl' : 'ltr'; c.textAlign = s > 0 ? 'right' : 'left';
      for (const q of rows) { c.font = q.font; c.fillText(q.line, s > 0 ? wide * R - pad : pad, q.y); }
    });
    const skin = new MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), m = lay(new PlaneGeometry(wide, tall * k), skin);
    m.rotation.x = -Math.PI / 2; m.position.set(x - (s * wide) / 2, YP + 0.004, z - (tall * k) / 2); m.renderOrder = 1;
    return skin;
  };
  await K.rest();
  const [from, won, asked, far, again] = text.marks;
  const inks = [
    [print([[from[0], 0.98], [from[1], 0.44]], s * 0.3, -0.85, 3.9)],
    [print([['1', 1.15]], s * 0.42, -5.0, 1), print([[won[0], 0.56], [won[1], 0.42]], s * 3.62, -5.0, 3)],
    [print([[asked[0], 0.72], [asked[1], 0.36]], -s * 1.14, -10.15, 2.6)],
    [print([[far[0], 0.92], [far[1], 0.42]], -s * 1.35, END - 0.5, 2.5)],
    [print([['1', 1.15]], s * 1.2, -7.55, 1, WIN), print([[again[0], 0.56], [again[1], 0.42]], s * 3.8, -12.7, 2.6)],
  ], ahead = print(text.next.map((q, i) => [q, i < 2 ? 0.6 : 0.42]), -s * 1.35, END - 0.5, 2.5);

  await K.rest();
  /* ---------- القطعة الناقصة: خطوط متقطعة في الفراغ، ثم جسم حين توضع ---------- */
  const ghost = plan(), middle = plan(), slab = new Group(), wide = HALF + 0.085;
  const posts: number[][] = []; for (const x of [-wide, wide]) for (let q = 0, i = 0; q < DEEP; q += DASH[i++ % 4]) if (i % 2 === 0) posts.push([x - 0.035, x + 0.035, -Math.min(DEEP, q + DASH[i % 4]), -q]);
  const upright = new BufferGeometry(); upright.setAttribute('position', new Float32BufferAttribute(posts.flatMap(([a, b, c, d]) => [a, c, END + 0.02, b, c, END + 0.02, b, d, END + 0.02, a, c, END + 0.02, b, d, END + 0.02, a, d, END + 0.02]), 3));
  const outline = new Group(); outline.add(new Mesh(upright, ghost)); scene.add(outline);
  for (const [a, b, c, d, w, h] of [[-wide, -L, -wide, END, 0.08, 0.02], [wide, -L, wide, END, 0.08, 0.02], [-wide, -L, wide, -L, 0.08, 0.02], [-wide, END, wide, END, 0.08, 0.02], [-wide, -L, -wide, END, 0.08, -DEEP], [wide, -L, wide, END, 0.08, -DEEP]]) lay(ribbon(straight(a, b, c, d), w, h, DASH), ghost, outline);
  lay(ribbon(straight(0, -L - 0.1, 0, END + 0.1), 0.13, 0.02, DASH), middle, outline);
  slab.add(made.slab, made.slabMat, made.slabRail, quads(section(-L + 0.004))); lay(ribbon(straight(0, -L, 0, END), INK, YP), paint, slab);
  scene.add(slab);

  await K.rest();
  /* ---------- من على الطاولة، ومن ينتظر بعدها ---------- */
  const bot = robot(), seat = chair(), lamp = pendant(4.8, 2.9), LAMP = new Vector3(-0.2 * s, 4.8, END - 5);
  seat.root.position.set(0.05 * s, 0, END - 5.5); seat.root.rotation.y = -0.3 * s; lamp.root.position.copy(LAMP); scene.add(bot.root, seat.root, lamp.root);

  await K.rest();
  /* ---------- الضوء: مصباح يتبع الروبوت، ومصباح ينتظر فوق الكرسي ---------- */
  const near = new SpotLight('#ffe9cd', 200, 34, 0.56, 1, 1.6), wait = new SpotLight('#fff0d9', 125, 26, 0.66, 0.85, 1.6), front = new SpotLight('#fff0d9', 44, 12, 0.24, 1, 1.6);
  for (const l of [near, wait]) { l.castShadow = true; l.shadow.mapSize.setScalar(o.level ? 512 : 1024); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.radius = 4; scene.add(l, l.target); }
  wait.shadow.autoUpdate = false; wait.shadow.needsUpdate = true;
  wait.position.copy(LAMP); wait.target.position.set(0, 0, END - 4.4); front.position.set(-s, 4.6, END - 0.4); front.target.position.set(0, 1.5, END - 5.6); scene.add(front, front.target); // والثاني لوجه الكرسي وحده
  K.sun.castShadow = false; K.sun.intensity = 0.16; K.sun.color.set('#cfd8ff'); K.sun.position.set(-s * 6, 10, 8); K.sky.intensity = 0.22; K.sky.color.set('#a9b6ff'); K.fill.position.set(s * 3, 3, 10); K.fill.target.position.set(0, -1, 0); K.fill.color.set('#fff0dc'); scene.add(K.fill.target);
  K.lamp.distance = 3.4; K.lamp.decay = 1.2;

  /* ---------- الحالة ---------- */
  type Ease = { x: number; v: number };
  const ease = (x: number): Ease => ({ x, v: 0 }), road = ease(0), put = ease(0), go = ease(0), toGap = ease(0), toSide = ease(0), shot: Shot = [...ROAD[0]];
  let t = 0, quick = false, view: 'road' | 'gap' | number = 'road', placed = false, held = false, dirty = true, w = 1, h = 1, first = true;
  /** اقتراب ناعم: يبدأ ويتوقف بلا قفزة. time زمن الوصول التقريبي، وmax أقصى سرعة */
  const glide = (e: Ease, to: number, dt: number, time: number, max = 1e3) => {
    const k = 2 / time, q = k * dt, d = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q), c = clamp(e.x - to, -max * time, max * time), g = (e.v + k * c) * dt, was = e.x;
    e.v = (e.v - k * g) * d; e.x = e.x - c + (c + g) * d;
    if (to - was > 0 === e.x > to || Math.abs(to - e.x) + Math.abs(e.v) * 0.05 < 4e-4) { e.x = to; e.v = 0; }
    return e.x !== to;
  };
  const between = (a: Shot, b: Shot, f: number) => a.map((v, i) => mix(v, b[i], f)) as Shot;
  const aim = (): Shot => {
    const i = Math.min(3, Math.floor(road.x)), a = between(ROAD[i], ROAD[i + 1], soft(road.x - i)), b = between(a, OVER, soft(go.x)), c = between(b, PIECE, soft(toGap.x) * (1 - soft(go.x)));
    return between(c, SIDE, soft(toSide.x));
  };
  const eye = new Vector3(), goal = new Vector3();
  function lookFrom([x, yy, z, az, el, hh, hw]: Shot) {
    const tan = Math.tan((FOV * Math.PI) / 360), d = Math.max(hh / tan, hw / tan / cam.aspect), a = (az * s * Math.PI) / 180, e = (el * Math.PI) / 180;
    goal.set(x * s, yy, z); eye.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(goal);
    cam.position.copy(eye); cam.lookAt(goal); cam.updateMatrixWorld();
  }
  function arrange() {
    const p = go.x > 0 ? cross(go.x) : place(road.x), stopped = soft((road.x - 2.72) / 0.24) * (1 - soft((road.x - 3.02) / 0.3)) * (1 - put.x);
    bot.set(p); K.lamp.color.copy(bot.light(stopped)); K.lamp.position.set(p.x + Math.sin(p.a) * 1.5, 0.42, p.z - Math.cos(p.a) * 1.5); K.lamp.intensity = mix(0.9, 10, stopped);
    near.position.set(p.x * 0.4 + s * 2.6, 9.5, p.z + 3.6); near.target.position.set(p.x * 0.6, 0, p.z - 1.1);
    slab.position.x = s * 15 * (1 - soft(put.x)); slab.visible = put.x > 0; ghost.opacity = mix(mix(0.62, 1, Math.max(toGap.x, stopped)), 0.4, put.x); middle.opacity = ghost.opacity * (1 - soft(put.x * 1.6 - 0.6));
    const awake = mix(mix(0.62, 1, soft((road.x - 1.9) / 1.1) * (1 - soft((road.x - 3.1) / 0.7))), 1.25, go.x) * mix(1, 0.7, toSide.x);
    wait.intensity = 125 * awake; front.intensity = 44 * awake; lamp.air.uniforms.power.value = 0.13 * awake; lamp.bulb.color.setScalar(clamp(0.7 + awake * 0.3)); (brink.material as ShaderMaterial).uniforms.power.value = mix(0.4, 0.82, clamp((awake - 0.6) / 0.4));
    const side = soft(toSide.x); K.fill.intensity = mix(0.18, 1.5, side); frame.ink.opacity = 1 - side; frame.discs.forEach((d) => d.quaternion.copy(cam.quaternion));
    drawers.forEach((d) => { d.g.position.z = d.out * 0.62; d.front.uniforms.power.value = d.lit; d.label.color.setScalar(d.lit); });
    inks.forEach((list, i) => { const lit = i === 3 ? 1 : clamp((road.x - i + 0.45) / 0.4); for (const m of list) m.opacity = mix(0.5, 1, lit); if (i === 4) won2.opacity = mix(0.5, 1, lit); });
    const over = Math.max(soft(go.x * 2), soft(toGap.x)); inks[3][0].opacity = 1 - over; ahead.opacity = over; // عند النظر إلى الفراغ: البطولة القادمة، لا الرحلة التي فاتت
  }

  const ray = new Raycaster(), tip = new Vector2(), hitAt = new Vector3(), floor = new Plane(new Vector3(0, 1, 0), 0), wall = new Plane(new Vector3(0, 0, 1), 0);
  await K.rest();
  /* ما يظهر في وضع المخطط: أضلاع الأجسام والروبوت كما هي الآن، مقصوصة على حدود الرسم، والخطة محوراً */
  const statics = [...K.edges, ...seat.edges.map((e) => e.map((q) => { const v = new Vector3(...(q as [number, number, number])).applyEuler(seat.root.rotation).add(seat.root.position); return [v.x, v.y, v.z]; })), ...crate(LAMP.x - 0.74, LAMP.y, LAMP.z - 0.74, LAMP.x + 0.74, LAMP.y + 0.5, LAMP.z + 0.74)];
  const lines3 = (path: { x: number; z: number }[]) => path.slice(1).map((p, i) => [[path[i].x, 0, path[i].z], [p.x, 0, p.z]]);
  const track = [...lines3(way.path.slice(0, at0[3] + 1)), ...lines3([[-1.05, -1.2], [1.05, -1.2], [1.05, 1.2], [-1.05, 1.2], [-1.05, -1.2]].map(([a, b]) => ({ x: a, z: HOME + b })))];
  const a4 = new Vector3(), clipped = (e: number[][], m?: Object3D) => {
    const q = e.map((p) => { a4.set(p[0], p[1], p[2]); if (m) a4.applyMatrix4(m.matrixWorld); return a4.applyMatrix4(cam.matrixWorldInverse).toArray(); }), n = -1.2;
    if (q[0][2] > n && q[1][2] > n) return null;
    if (q[0][2] > n || q[1][2] > n) { const [i, j] = q[0][2] > n ? [0, 1] : [1, 0], f = (n - q[j][2]) / (q[i][2] - q[j][2]); const to = q[i]; q[i] = q[j].map((v, k) => v + (to[k] - v) * f) as [number, number, number]; }
    const [[x0, y0], [x1, y1]] = q.map((p) => { a4.fromArray(p).applyMatrix4(cam.projectionMatrix); return [((a4.x + 1) / 2) * w, ((1 - a4.y) / 2) * h]; });
    let lo = 0, hi = 1; for (const [d, m0, m1] of [[x1 - x0, -x0, w - x0], [y1 - y0, -y0, h - y0]]) { if (!d) { if (m0 > 0 || m1 < 0) return null; continue; } const [a, b] = d > 0 ? [m0 / d, m1 / d] : [m1 / d, m0 / d]; lo = Math.max(lo, a); hi = Math.min(hi, b); }
    return lo < hi ? [[x0 + (x1 - x0) * lo, y0 + (y1 - y0) * lo], [x0 + (x1 - x0) * hi, y0 + (y1 - y0) * hi]] : null;
  };
  Object.assign(K.r.domElement, {
    wire: () => { bot.root.updateMatrixWorld(true); return { lines: [...statics.map((e) => clipped(e)), ...track.map((e) => clipped(e)), ...bot.edges.map((e) => clipped(e, bot.root))].filter(Boolean), axis: lines3(route).map((e) => clipped(e)).filter(Boolean).flat() }; },
  });

  return {
    canvas: K.r.domElement,
    size(a, b, ratio) { w = a; h = b; K.size(a, b, ratio); gap.value = clamp((6.5 * 2 * 23.5 * Math.tan((FOV * Math.PI) / 360)) / b, 0.13, 0.24); lookFrom(shot); dirty = true; },
    go(n, fast = false) { t = clamp(n, 0, 4); quick = fast; placed = false; },
    where: () => road.x, look(v) { view = v; }, bridge(on) { placed = on; }, hold(on) { held = on; },
    hit(x, yy) {
      ray.setFromCamera(tip.set((x / w) * 2 - 1, 1 - (yy / h) * 2), cam);
      if (!ray.ray.intersectPlane(floor, hitAt)) return road.x;
      let best = 1e9, to = t;
      // قرب الحافة يتراكب الطريق وفرع العودة: يُفضَّل ما هو أقرب إلى مكان الروبوت الآن
      way.path.forEach((p, i) => { const jump = Math.abs(times[i] - t); if (jump > 1.3) return; const d = Math.hypot(p.x - hitAt.x, p.z + Math.cos(p.a) * -AXLE - hitAt.z) + jump * 0.6; if (d < best) { best = d; to = times[i]; } });
      return to;
    },
    pick(x, yy) {
      ray.setFromCamera(tip.set((x / w) * 2 - 1, 1 - (yy / h) * 2), cam);
      const f = ray.ray.intersectPlane(wall, hitAt);
      if (f && Math.abs(f.x) < HALF && f.y < 0 && f.y > -DEEP) return { layer: Math.min(3, Math.floor((-f.y - MAT) / (LAYER + SEAM))) };
      const q = ray.ray.intersectPlane(floor, hitAt);
      if (!q || Math.abs(q.x) > HALF + 0.6 || q.z > 0.4 || q.z < END - FAR) return null;
      return q.z < -L ? 'gap' : [0, 1, 2, 3, 4].map((i) => ({ i, d: Math.hypot(place(i).x - q.x, place(i).z - q.z) })).sort((a, b) => a.d - b.d)[0].i;
    },
    layer: (i) => K.at(s * (HALF - 0.03), y(i) - LAYER / 2, drawers[i].g.position.z + 0.02),
    step(dt, still) {
      const jump = still || first, was = [road.x, put.x, go.x]; let busy = false; first = false;
      const move = (e: Ease, to: number, time: number, max?: number) => { if (jump) { e.x = to; e.v = 0; } else busy = glide(e, to, dt, time, max) || busy; };
      const returning = !jump && go.x > 0.002, aimT = placed || returning ? 3 : t, there = Math.abs(road.x - 3) < 0.03;
      move(road, aimT, quick ? 0.09 : 0.34, quick ? 30 : Math.max(1.5, Math.abs(aimT - road.x) * 1.5));
      move(put, placed ? (there || put.x > 0.5 || jump ? 1 : 0) : returning ? 1 : 0, 0.34);
      move(go, placed && put.x > 0.985 ? 1 : 0, 0.5, placed ? 0.75 : 1.4);
      move(toGap, view === 'gap' || placed ? 1 : 0, 0.4); move(toSide, typeof view === 'number' ? 1 : 0, 0.42);
      drawers.forEach((d, i) => { const on = view === i, out = on ? 1 : 0, lit = typeof view === 'number' ? (on ? 1.06 : 0.36) : 0.86, f = jump ? 1 : 1 - Math.exp(-dt * 9); for (const [k, to] of [['out', out], ['lit', lit]] as const) { d[k] += (to - d[k]) * f; if (Math.abs(to - d[k]) < 0.002) d[k] = to; else busy = true; } });
      const want = aim(), f = jump ? 1 : 1 - Math.exp(-dt * 6.5);
      if (!held || jump) want.forEach((v, i) => { shot[i] += (v - shot[i]) * f; if (Math.abs(v - shot[i]) < 0.0015) shot[i] = v; else busy = true; });
      if (was[0] !== road.x || was[1] !== put.x || was[2] !== go.x || drawers.some((d) => d.out % 1)) dirty = true;
      if (go.x > 0 || was[2] > 0 || put.x !== was[1]) wait.shadow.needsUpdate = true;
      lookFrom(shot); arrange();
      return busy;
    },
    draw() { K.draw(dirty); dirty = false; },
    warm: K.warm, dispose: K.dispose,
  };
}

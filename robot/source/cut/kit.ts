// أدوات المقاطع المجسمة: أجسام مغلقة، ووجه قطع مظلّل كالرسم الهندسي، وإطار المقطع بحرفيه، وشمس ومصباح.
// كل جسم مغلق من كل جهاته: حين يقصّه المستوى يظهر باطنه وجهاً مظلّلاً، فيبدو مادة مصمتة
import {
  AmbientLight, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap,
  PerspectiveCamera, Plane, PlaneGeometry, PointLight, Scene, ShaderMaterial, ShadowMaterial, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer, type MeshStandardMaterialParameters,
} from 'three';
import { sunlight } from '../core/sun';

export const mix = (a: number, b: number, f: number) => a + (b - a) * f;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const soft = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
/** لون الهوية: بنفسجي التميمة */
export const TIE = '#7c3aed';

export const picture = (src: string) => new Promise<Texture>((ok, no) => {
  const i = new Image();
  i.onload = () => { const t = new Texture(i); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; ok(t); };
  i.onerror = () => no(new Error(src)); i.src = src;
});
export const board = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
};

/** slit: فرجة شعرة بين الأجسام المتلاصقة تمنع تطابق السطوح */
export function createKit(o: { level: number; fov: number; planes: Plane[]; slit?: number; near?: number }) {
  const r = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.toneMapping = NeutralToneMapping; r.localClippingEnabled = true;
  r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.shadowMap.autoUpdate = false;
  r.debug.checkShaderErrors = import.meta.env.DEV; // قراءة سجل الأخطاء توقف الصفحة حتى تنتهي الترجمة
  /** بين خطوتين ثقيلتين: يعيد الدور للمتصفح إن طال العمل، فلا تتوقف الصفحة والمجسم يُبنى */
  let since = performance.now();
  const rest = async () => { if (performance.now() - since > 5) { await new Promise((ok) => setTimeout(ok)); since = performance.now(); } };
  const scene = new Scene(), cam = new PerspectiveCamera(o.fov, 1, o.near ?? 1, 140), unit = new BoxGeometry(1, 1, 1).toNonIndexed(), up = unit.getAttribute('position'), un = unit.getAttribute('normal');
  const parts: Record<string, number[]> = {}, all: number[] = [], edges: number[][][] = [];

  let local: Matrix4 = null, turn = new Matrix3();
  const v3 = new Vector3(), world = (a: number[]) => (local ? v3.set(a[0], a[1], a[2]).applyMatrix4(local).toArray() : a), facing = (x: number, y: number, z: number) => (local ? v3.set(x, y, z).applyMatrix3(turn).normalize().toArray() : [x, y, z]);
  /** ما يُبنى بعدها يوضع في هذا الإطار المحلي. null يعيد إطار المشهد */
  const use = (m: Matrix4 | null) => { local = m; if (m) turn = new Matrix3().getNormalMatrix(m); };
  /** صندوق بحدوده الستة. line: تُرسم أضلاعه في وضع المخطط */
  const box = (key: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, line = false) => {
    if (line) for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) edges.push([a, b].map((i) => world([i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0])));
    const p = (parts[key] ??= []), e = o.slit ?? 0.003; x0 += e; x1 -= e; y0 += e; y1 -= e; z0 += e; z1 -= e;
    for (let i = 0; i < up.count; i++) { const v = world([mix(x0, x1, up.getX(i) + 0.5), mix(y0, y1, up.getY(i) + 0.5), mix(z0, z1, up.getZ(i) + 0.5)]); p.push(...v, ...facing(un.getX(i), un.getY(i), un.getZ(i))); all.push(...v); }
  };
  /** أي جسم مغلق آخر، بموضعه في الإطار الحالي */
  const solid = (key: string, geo: BufferGeometry) => {
    const g = geo.index ? geo.toNonIndexed() : geo, a = g.getAttribute('position'), n = g.getAttribute('normal'), p = (parts[key] ??= []);
    for (let i = 0; i < a.count; i++) { const v = world([a.getX(i), a.getY(i), a.getZ(i)]); p.push(...v, ...facing(n.getX(i), n.getY(i), n.getZ(i))); all.push(...v); }
    geo.dispose(); if (g !== geo) g.dispose();
  };
  const geometry = (p: number[]) => {
    const g = new BufferGeometry(), n = p.length / 6, a = new Float32Array(n * 3), b = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { a[i * 3 + k] = p[i * 6 + k]; b[i * 3 + k] = p[i * 6 + 3 + k]; }
    g.setAttribute('position', new Float32BufferAttribute(a, 3)); g.setAttribute('normal', new Float32BufferAttribute(b, 3));
    return g;
  };

  /* وجه القطع: قرمزي بخطوط مائلة ثابتة على مستوى القطع نفسه، لا على الشاشة */
  const cap = new ShaderMaterial({
    side: BackSide, clipping: true, clippingPlanes: o.planes, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 6, // خلف حواف الأجسام فلا يتسرب لونه منها
    uniforms: { cut: { value: o.planes[0] }, u: { value: new Vector3(1, 0, 0) }, v: { value: new Vector3(0, 1, 0) }, gap: { value: 0.13 }, dim: { value: 1 }, n: { value: new Vector3() }, c: { value: 0 } },
    vertexShader: '#include <clipping_planes_pars_vertex>\nvarying vec3 w;void main(){\n#include <begin_vertex>\nw=(modelMatrix*vec4(position,1.)).xyz;\n#include <project_vertex>\n#include <clipping_planes_vertex>\n}',
    fragmentShader: `#include <clipping_planes_pars_fragment>
uniform vec3 u,v,n;uniform float gap,dim,c;varying vec3 w;void main(){
#include <clipping_planes_fragment>
vec3 d=w-cameraPosition;float t=-(dot(n,cameraPosition)+c)/dot(n,d);vec3 q=cameraPosition+d*t;
float s=(dot(q,u)+dot(q,v))/gap,f=abs(fract(s)-.5),a=max(fwidth(s),1e-4);
gl_FragColor=vec4(mix(vec3(.608,.106,.2),vec3(.93,.72,.76),smoothstep(.13+a,.13-a,f))*dim,1.);}`,
  });

  /** يجمع الأجسام في شبكة واحدة لكل مادة، ثم وجه القطع لها كلها */
  const build = (looks: Record<string, MeshStandardMaterialParameters>) => {
    const made: Record<string, Mesh<BufferGeometry, MeshStandardMaterial>> = {};
    for (const key in parts) {
      const m = (made[key] = new Mesh(geometry(parts[key]), new MeshStandardMaterial({ roughness: 0.9, clippingPlanes: o.planes, clipShadows: true, ...looks[key] })));
      m.castShadow = m.receiveShadow = true; scene.add(m);
    }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(all, 3));
    const face = new Mesh(g, cap); scene.add(face);
    return { made, face };
  };

  /** صور على مستويات صغيرة من أطلس واحد. c الزاوية السفلى، وa وb متجها العرض والارتفاع، والأخير مكانها في الأطلس بالبكسل */
  const pictures = (atlas: Texture, W: number, H: number, list: [number[], number[], number[], number[]][]) => {
    const pos: number[] = [], uv: number[] = [];
    for (const [c, a, b, [u, v, w, h]] of list) for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(...[0, 1, 2].map((k) => c[k] + a[k] * s + b[k] * t)); uv.push((u + w * s) / W, 1 - (v + h * (1 - t)) / H); }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    const m = new Mesh(g, new MeshBasicMaterial({ map: atlas, clippingPlanes: o.planes, side: DoubleSide, toneMapped: false }));
    scene.add(m);
    return m;
  };

  /** إطار المقطع: محور متقطع حول مستطيل في وسطه نقطة الأصل، وقرص بنجمة هورايزون عند طرفي ضلعه الأعلى. big تكبّر الخط والقرص */
  const frame = (w: number, h: number, big = 1) => {
    const g = new Group(), pos: number[] = [], bar = 0.055 * big, R = 0.525 * big;
    const quad = (x: number, y: number, a: number, b: number) => { for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) pos.push(x + (s * a) / 2, y + (t * b) / 2, 0); };
    const dash = (len: number, put: (mid: number, size: number) => void) => { for (let x = 0; x < len;) for (const [n, on] of [[0.6, 1], [0.13, 0], [0.1, 1], [0.13, 0]]) { const e = Math.min(len, x + n * big); if (on && e > x) put((x + e) / 2, e - x); x += n * big; if (x >= len) break; } };
    for (const s of [-1, 1]) dash(h, (m, n) => quad((s * w) / 2, m - h / 2, bar, n));
    for (const s of [-1, 1]) dash(w, (m, n) => quad(m - w / 2, (s * h) / 2, n, bar));
    const lines = new BufferGeometry(); lines.setAttribute('position', new Float32BufferAttribute(pos, 3));
    const ink = new MeshBasicMaterial({ color: TIE, toneMapped: false, side: DoubleSide });
    g.add(new Mesh(lines, ink));
    const map = board(128, 128, (c) => { c.fillStyle = TIE; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4, d = i % 2 ? 9 : 42; c.lineTo(64 + Math.sin(q) * d, 64 - Math.cos(q) * d); } c.fill(); });
    const skin = new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthTest: false });
    const discs = [-1, 1].map((s) => { const m = new Mesh(new PlaneGeometry(R * 2, R * 2), skin); m.position.set((s * w) / 2, h / 2, 0.03); m.renderOrder = 6; g.add(m); return m; });
    scene.add(g);
    return Object.assign(g, { discs, ink });
  };

  /* الضوء */
  const sun = new DirectionalLight('#fff6ea', 2.5), fill = new DirectionalLight('#dfe8ff', 0.75), sky = new AmbientLight('#ffffff', 1.25), lamp = new PointLight('#ffd9a8', 0, 5.5, 1.1);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(o.level ? 1024 : 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, sun.target, fill, sky, lamp);
  /** بعد وضع الشمس حيث كانت في الصورة الثابتة: ضوء بنغازي الآن. set يضبط القوة واللون على ما كانا في الصورة، وwarm كم يبقى من دفئه */
  const daylight = () => {
    const at = sun.target.position, off = sun.position.clone().sub(at), far = off.length(), S = sunlight(off.toArray()), c = new Color(), base = { tone: sun.color.clone(), k: sun.intensity, s: sky.intensity };
    return {
      step(dt: number, still: boolean) { const moved = S.step(dt, still); if (moved) { const { dir } = S.now; sun.position.set(at.x + dir[0] * far, at.y + dir[1] * far, at.z + dir[2] * far); } return moved; },
      set(k = base.k, s = base.s, tone = base.tone, warm = 1) { const { now } = S, [a, b, d] = now.tint.map((v) => mix(1, v, warm)); sun.intensity = k * mix(1, now.sun, warm); sky.intensity = s * mix(1, now.sky, warm); sun.color.copy(tone).multiply(c.setRGB(a, b, d)); },
    };
  };
  /** أرض لا يظهر منها إلا الظل. يتلاشى كلما ابتعد عن المجسم، وعند حدود اللوحة فلا يُقصّ. x وz وسط المجسم */
  const edge = { value: new Vector2(1, 1) };
  const ground = (y: number, reach: number, dark = 0.2, x = 0, z = 0) => {
    const skin = new ShadowMaterial({ opacity: dark, transparent: false, depthWrite: false }), m = new Mesh(new PlaneGeometry(reach * 2.2, reach * 2.2), skin); // تُرسم أولاً، فلا يظهر الظل على وجه القطع
    skin.onBeforeCompile = (sh) => {
      sh.uniforms.edge = edge;
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vG;\nvoid main() { vG=position.xy;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec2 vG;uniform vec2 edge;\nvoid main() { vec2 e=min(gl_FragCoord.xy,edge-gl_FragCoord.xy)/edge;').replace('opacity * ( 1.0 - getShadowMask() )', `opacity * ( 1.0 - getShadowMask() ) * (1.-smoothstep(${(reach * 0.4).toFixed(1)}, ${reach.toFixed(1)}, length(vG))) * smoothstep(0., .16, e.x) * smoothstep(0., .06, e.y)`);
    };
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; m.renderOrder = -1; scene.add(m);
    return m;
  };

  const p3 = new Vector3();
  let w = 1, h = 1;
  const at = (x: number, y: number, z: number): [number, number] => { p3.set(x, y, z).project(cam); return [((p3.x + 1) / 2) * w, ((1 - p3.y) / 2) * h]; };
  /* حدود الأجسام كما تظهر الآن، يقرؤها وضع المخطط. ما قصّه المستوى لا يُرسم */
  const seen = (e: number[][]) => {
    let [a, b] = e;
    for (const q of o.planes) {
      const [da, db] = [a, b].map((c) => q.distanceToPoint(p3.set(c[0], c[1], c[2]))), at2 = (f: number) => a.map((v, k) => v + (b[k] - v) * f);
      if (da <= 0 && db <= 0) return null;
      if (da < 0) a = at2(da / (da - db)); else if (db < 0) b = at2(da / (da - db));
    }
    return [a, b];
  };
  Object.assign(r.domElement, { wire: () => ({ lines: edges.map(seen).filter(Boolean).map((e) => e.map((c) => at(c[0], c[1], c[2]))), axis: [] }) });
  return {
    r, scene, cam, use, box, solid, build, pictures, frame, ground, daylight, sun, fill, sky, lamp, cap, edges, at, rest,
    /** يترجم المظللات في الخلفية قبل أول رسم */
    warm: async () => { await rest(); await r.compileAsync(scene, cam); },
    size(W: number, H: number, ratio: number) { w = W; h = H; r.setDrawingBufferSize(W, H, ratio); r.getDrawingBufferSize(edge.value); cam.aspect = W / H; cam.updateProjectionMatrix(); },
    /** shadows: هل تغيّر ما يلقي ظلاً منذ آخر رسم؟ */
    draw(shadows: boolean) { const q = o.planes[0]; cap.uniforms.n.value.copy(q.normal); cap.uniforms.c.value = q.constant; if (shadows) r.shadowMap.needsUpdate = true; r.render(scene, cam); },
    dispose() {
      scene.traverse((x: any) => { x.geometry?.dispose(); for (const m of [x.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } });
      unit.dispose(); sun.shadow.map?.dispose(); r.dispose(); if (!r.getContext().isContextLost()) r.forceContextLoss(); r.domElement.remove();
    },
  };
}
export type Kit = ReturnType<typeof createKit>;

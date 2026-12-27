// طاولة هورايزون. الروبوت يتبع الإصبع على الخط: محطة بعد محطة، ثم الحافة التي لم يعبرها الفريق.
// الكمبيوتر: سحب على الطاولة نفسها، أو ضغط على سطر. الهاتف: السطر الذي تقرؤه يحرّك الروبوت، ثم يريك الفراغ، ثم طبقات الدور
import type { Mount } from '../core/context';
import { lead } from './lead';
import { follow } from './rows';
import { stage } from './stage';
import type { Table } from './table.scene';

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v)), STEP = 25;

const mount: Mount = (el, ctx) => {
  const $ = <T extends Element = HTMLElement>(s: string) => el.querySelector<T>(s), all = (s: string) => [...el.querySelectorAll<HTMLElement>(s)], on = { signal: ctx.signal }, s = ctx.rtl ? 1 : -1;
  const view = $('.cut__view'), bar = $<HTMLInputElement>('.cut__bar input'), piece = $('.tb__piece'), put = piece.querySelector('button'), word = put.querySelector('.btn-t') ?? put, say = word.textContent;
  const stops = all('[data-stop]'), roles = all('[data-role]'), next = $('[data-ahead]'), press = (r: HTMLElement) => r.querySelector('button');
  let v = 0, look: 'road' | 'gap' | number = 'road', placed = false, ready = false, mine = false;

  const S = stage<Table>(view, ctx, async (level) => (await import('./table.scene')).createTable({ level, s, text: { next: JSON.parse(view.dataset.next), marks: JSON.parse(view.dataset.marks), layers: JSON.parse(view.dataset.layers) } }), {
    ready() {
      ready = true; bar.disabled = put.disabled = false; [...stops, next, ...roles].forEach((r) => (press(r).disabled = false)); el.classList.add('on');
      if (S.still) road(100); else if (phone.matches) F.again(); else arrive.observe(view);
      show();
    },
    frame: point,
    lost() { rest(); el.classList.add('flat'); }, // تبقى الصورة، والنص كله ظاهر بجانبها
  });
  // بعد المحطات الخمس سطران يعرضان الفراغ: البطولة القادمة، ثم القطعة الناقصة
  const rows = [...stops, next, piece, ...roles], GAP = stops.length, ROLE = GAP + 2;
  const F = follow(rows, view.parentElement, ctx, (i) => { if (!ready || S.still) return; if (i < 0) road(0); else if (i < GAP) road(i * STEP); else if (i >= ROLE) turn(i - ROLE); else if (look !== 'gap') turn('gap'); }), { phone } = F;
  const line = lead(el.querySelector('.cut__in'), ctx);

  /** خط الدلالة من سطر الدور إلى طبقته، ما دام السطر على الشاشة */
  function point() {
    const p = S.piece();
    if (!p || phone.matches || typeof look !== 'number') return line.hide();
    const r = press(roles[look]).getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight) line.hide(); else line.to(press(roles[look]), view, p.layer(look));
  }
  function show() {
    if (!ready) return;
    const at = Math.floor((v + 3) / STEP);
    stops.forEach((r, i) => { const lit = look === 'road' && i === at; r.classList.toggle('is-open', typeof look !== 'number' && i <= at); r.classList.toggle('is-lit', lit); press(r).setAttribute('aria-pressed', String(lit)); });
    roles.forEach((r, i) => { r.classList.toggle('is-lit', look === i); press(r).setAttribute('aria-pressed', String(look === i)); });
    next.classList.toggle('is-lit', look === 'gap'); press(next).setAttribute('aria-pressed', String(look === 'gap'));
    piece.classList.toggle('is-placed', placed); put.setAttribute('aria-pressed', String(placed)); word.textContent = placed ? put.dataset.lift : say;
    bar.setAttribute('aria-valuetext', (placed ? piece.querySelector('h3') : press(stops[at])).textContent);
  }
  /** بلا مجسم: النص كما كُتب، بلا علامات ولا أزرار تعمل */
  function rest() {
    ready = placed = false; el.classList.remove('on', 'grab'); piece.classList.remove('is-placed'); line.hide();
    bar.disabled = put.disabled = true; bar.value = '0'; bar.removeAttribute('aria-valuetext'); word.textContent = say; put.setAttribute('aria-pressed', 'false');
    [...stops, next, ...roles].forEach((r) => { r.classList.remove('is-open', 'is-lit'); press(r).disabled = true; press(r).removeAttribute('aria-pressed'); });
  }
  /** الروبوت على الطريق. القطعة الناقصة تُرفع: القصة كما حدثت */
  function road(n: number, fast = false) { v = clamp(n); look = 'road'; send(fast); }
  /** الكاميرا إلى الفراغ أو إلى طبقة */
  function turn(to: 'gap' | number) { v = to === 'gap' ? 75 : 0; look = to; send(); }
  function send(fast = false) {
    placed = false; bar.value = String(v);
    const p = S.piece(); p?.go(v / STEP, fast); p?.look(look);
    show(); S.wake();
  }

  bar.addEventListener('input', () => { mine = true; road(+bar.value, true); }, on);
  stops.forEach((r, i) => press(r).addEventListener('click', () => { mine = true; road(i * STEP); F.bring(i); }, on));
  roles.forEach((r, i) => press(r).addEventListener('click', () => { mine = true; turn(i); F.bring(ROLE + i); }, on));
  press(next).addEventListener('click', () => { mine = true; turn('gap'); F.bring(GAP); }, on);
  put.addEventListener('click', () => { mine = true; const next = !placed; if (look !== 'gap') turn('gap'); placed = next; S.piece()?.bridge(next); show(); S.wake(); }, on);
  addEventListener('scroll', () => { if (typeof look === 'number') point(); }, { ...on, passive: true });

  /* السحب. بالمؤشر: الروبوت تحت المؤشر على الطاولة نفسها، والكاميرا ثابتة حتى تتركه. باللمس: سحب أفقي، والعمودي يبقى للصفحة */
  let g: { id: number; x: number; y: number; v: number; far: boolean; free: boolean } | null = null;
  const spot = (e: PointerEvent): [number, number] => { const b = view.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  view.addEventListener('pointerdown', (e) => { if (ready && e.isPrimary && !e.button) g = { id: e.pointerId, x: e.clientX, y: e.clientY, v, far: false, free: e.pointerType === 'mouse' && look === 'road' }; }, on);
  view.addEventListener('pointermove', (e) => {
    if (e.pointerId !== g?.id) return;
    const dx = e.clientX - g.x, p = S.piece();
    if (!g.far && Math.hypot(dx, g.free ? e.clientY - g.y : 0) < 5) return;
    if (!g.far) { view.setPointerCapture(g.id); el.classList.add('grab'); g.far = true; p?.hold(g.free); }
    mine = true;
    road(g.free && p ? p.hit(...spot(e)) * STEP : g.v - ((s * dx) / view.clientWidth) * 110, true);
  }, on);
  const drop = (e: PointerEvent) => {
    if (e.pointerId !== g?.id) return;
    const { far } = g, p = S.piece(); g = null; el.classList.remove('grab'); p?.hold(false); S.wake();
    if (far || e.type !== 'pointerup' || !p) return;
    // ضغطة: على طبقة تخرجها، وعلى الفراغ تريه، وعلى الطاولة ترسل الروبوت إلى أقرب محطة
    const to = p.pick(...spot(e)); if (to === null) return;
    mine = true;
    if (typeof to === 'number') { road(to * STEP); F.bring(to); } else if (to === 'gap') { turn('gap'); F.bring(GAP); } else { turn(to.layer); F.bring(ROLE + to.layer); }
  };
  view.addEventListener('pointerup', drop, on); view.addEventListener('pointercancel', drop, on);

  // الكمبيوتر: عند الوصول يمشي الروبوت مرة واحدة إلى المحطة الثانية، فيُفهم أنه يُسحب
  const arrive = new IntersectionObserver((list) => { if (list.at(-1).isIntersecting) { arrive.disconnect(); if (!mine && !v) road(STEP); } }, { threshold: 0.6 });

  ctx.onDestroy(() => { arrive.disconnect(); rest(); el.classList.remove('flat'); });
};
export default mount;

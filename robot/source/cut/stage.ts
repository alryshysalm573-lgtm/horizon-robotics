// مشترك بين المقاطع الثلاثة: يحمّل المجسم، ويرسم عند الحاجة فقط، ويخفض الجودة عند البطء، ويرجع إلى الصورة عند التعذر.
// المقطع نفسه في ملفين: house.scene.ts للمجسم، وhouse.ts لليد والنص. ومثله building وtable
import type { Ctx } from '../core/context';
import { gpu } from '../core/gpu';

export interface Piece {
  canvas: HTMLCanvasElement;
  size(w: number, h: number, ratio: number): void;
  /** خطوة زمنية. يعيد true ما دام شيء يتحرك. still: الوصول فوراً بلا حركة */
  step(dt: number, still: boolean): boolean;
  /** ما يُجهَّز في الخلفية قبل أول رسم */
  warm(): Promise<unknown>;
  draw(): void;
  dispose(): void;
}

export function stage<P extends Piece>(box: HTMLElement, ctx: Ctx, make: (level: number) => Promise<P>, on: { ready(p: P): void; frame?(p: P): void; lost?(): void }) {
  const still = !ctx.motion || ctx.lite, sign = { signal: ctx.signal };
  let piece: P = null, soon: P = null, level = ctx.lite ? 1 : 0, raf = 0, last = 0, seen = false, frames = 0, spent = 0, stamp = 0, w = 0, h = 0, gone = false;

  const wake = () => { if (!raf && piece && seen && !document.hidden && !ctx.dead) { last = 0; raf = requestAnimationFrame(tick); } };
  function tick(t: number) {
    raf = 0;
    if (!piece) return;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60, busy = piece.step(dt, still);
    last = t;
    piece.draw(); on.frame?.(piece);
    if (busy && seen) raf = requestAnimationFrame(tick); // خارج الشاشة تتوقف الحركة، وتكمل من مكانها عند الرجوع
    // متوسط زمن الإطارات المتتابعة: 24 إطاراً، أو أقل إن كانت بطيئة جداً
    if (busy && stamp) {
      spent += t - stamp; frames++;
      if (frames === 24 || (frames >= 3 && spent > 450)) {
        const avg = spent / frames;
        frames = spent = 0;
        if (avg > 140 && level === 2) return lose(); // الجهاز لا يحتمل المجسم: الصورة والنص كاملان
        if (avg > 26 && level < 2) { level = avg > 60 ? 2 : level + 1; fit(); stamp = 0; return; }
      }
    }
    stamp = raf ? t : 0;
  }
  const fit = () => { const p = piece ?? soon; if (p && w && h) { p.size(w, h, Math.min(devicePixelRatio, [2, 1.5, 1][level])); wake(); } };
  function lose() {
    if (gone) return;
    gone = true; cancelAnimationFrame(raf); raf = 0;
    const p = piece; piece = null;
    box.classList.remove('gl');
    try { p?.dispose(); } catch { /* السياق ضاع أصلاً */ }
    if (!ctx.dead) on.lost?.();
  }

  const ro = new ResizeObserver(([e]) => { w = Math.round(e.contentRect.width); h = Math.round(e.contentRect.height); fit(); });
  const io = new IntersectionObserver((list) => { seen = list.at(-1).isIntersecting; wake(); }, { rootMargin: '120px' });
  ro.observe(box); io.observe(box);
  document.addEventListener('visibilitychange', wake, sign);
  ctx.onDestroy(() => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); gone = true; box.classList.remove('gl'); const p = piece; piece = null; p?.dispose(); });

  if (gpu()) {
    // الغلاف ينكشف أولاً، ثم يبدأ العمل الثقيل: فلا يتقطع الكشف
    const calm = Promise.allSettled([...document.querySelectorAll('.cover__pic')].flatMap((x) => x.getAnimations()).map((a) => a.finished));
    calm.then(() => (ctx.dead ? null : make(level))).then(async (p) => {
      if (!p) return;
      p.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lose(); }, sign);
      soon = p;
      if (!ctx.dead) { fit(); await p.warm(); }
      soon = null;
      if (ctx.dead || gone) return p.dispose();
      piece = p;
      p.canvas.setAttribute('aria-hidden', 'true');
      box.append(p.canvas); on.ready(p);
      p.step(0, true); p.draw(); on.frame?.(p);
      box.classList.add('gl'); wake();
    }).catch((e) => { console.warn('[cut]', e); lose(); });
  } else queueMicrotask(lose);
  return { wake, still, piece: () => piece };
}

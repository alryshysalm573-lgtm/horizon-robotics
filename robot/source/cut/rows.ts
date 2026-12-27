// الهاتف: المجسم ثابت أعلى الشاشة والأسطر تمر تحته. السطر الأول تحته هو ما يعرضه المجسم، فالقراءة نفسها تحرّكه
import type { Ctx } from '../core/context';

export const PHONE = '(max-width:899px)';
/** pick(i): السطر الذي وصل إلى القراءة. -1 قبل أن يبدأ الزائر */
export function follow(rows: HTMLElement[], stage: Element, ctx: Ctx, pick: (i: number) => void) {
  const phone = matchMedia(PHONE);
  let row = -2, queued = 0;
  const look = () => {
    queued = 0;
    if (!phone.matches || !ctx.motion) return;
    const edge = stage.getBoundingClientRect().bottom, first = rows[0].getBoundingClientRect();
    let i = -1;
    if (first.top < innerHeight * 0.8) { i = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return b.top + b.height * 0.5 > edge; }); if (i < 0) i = rows.length - 1; }
    if (i !== row) { row = i; pick(i); }
  };
  const again = () => { row = -2; look(); };
  addEventListener('scroll', () => { if (!queued) queued = requestAnimationFrame(look); }, { signal: ctx.signal, passive: true });
  phone.addEventListener('change', again, { signal: ctx.signal });
  ctx.onDestroy(() => cancelAnimationFrame(queued));
  /** ضغطة على سطر في الهاتف توصله إلى مكان القراءة */
  const bring = (i: number) => { if (phone.matches) rows[i].scrollIntoView({ block: 'start', behavior: ctx.motion ? 'smooth' : 'auto' }); };
  return { phone, again, bring };
}

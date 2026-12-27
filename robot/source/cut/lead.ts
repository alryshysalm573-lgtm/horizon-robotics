// خط الدلالة كما في الرسم الهندسي: يخرج من الكلمة إلى ما تدل عليه
import type { Ctx } from '../core/context';

const NS = 'http://www.w3.org/2000/svg';
function pen(host: HTMLElement, ctx: Ctx, cls = '') {
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle');
  svg.setAttribute('class', `leader${cls}`); svg.setAttribute('aria-hidden', 'true'); dot.setAttribute('r', '4.5');
  svg.append(path, dot); host.append(svg);
  ctx.onDestroy(() => svg.remove());
  return { svg, path, line(d: string, x: number, y: number) { path.setAttribute('d', d); dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1)); svg.classList.add('is-on'); }, hide() { svg.classList.remove('is-on'); } };
}

/** في المقاطع: من حافة الكلمة إلى نقطة داخل المجسم، ويتبعها */
export function lead(host: HTMLElement, ctx: Ctx) {
  const p = pen(host, ctx);
  return {
    to(from: Element, view: Element, [px, py]: [number, number]) {
      const h = host.getBoundingClientRect(), a = from.getBoundingClientRect(), v = view.getBoundingClientRect();
      const x1 = v.left + px - h.left, y1 = v.top + py - h.top, after = x1 > (a.left + a.right) / 2 - h.left, d = after ? 1 : -1, x0 = (after ? a.right : a.left) + d * 9 - h.left, y0 = a.top + a.height / 2 - h.top;
      const bend = x1 - d * Math.min(Math.abs(y1 - y0), Math.abs(x1 - x0) * 0.6);
      p.line(`M${x0.toFixed(1)} ${y0.toFixed(1)}H${bend.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`, x1, y1);
    },
    hide: p.hide,
  };
}

/** تحت الجمل: الخط الذي تحت الجملة يمتد منها، ويُرسم حتى دليلها. لجار بجانب النص خط مائل، ولما تحته يمشي في الهامش وينزل */
export function tether(host: HTMLElement, ctx: Ctx) {
  const p = pen(host, ctx, ' leader--say'), type = document.createElement('canvas').getContext('2d'), range = document.createRange();
  p.path.setAttribute('pathLength', '1');
  /** آخر سطر من الجملة: طرفاه، وموضع الخط الذي تحته محسوباً من مقاييس الخط نفسه */
  const last = (say: Element) => {
    range.selectNodeContents(say);
    const all = [...range.getClientRects()], z = all.at(-1);
    if (!z) return null;
    const row = all.filter((r) => Math.abs(r.top + r.height / 2 - z.top - z.height / 2) < z.height / 2), s = getComputedStyle(say);
    type.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const m = type.measureText('x');
    return { left: Math.min(...row.map((r) => r.left)), right: Math.max(...row.map((r) => r.right)), y: z.top + z.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + (parseFloat(s.textUnderlineOffset) || 0) + (parseFloat(s.textDecorationThickness) || 2) / 2 };
  };
  return {
    /** column: عمود النص. target: العنصر، ونقطة الوصول داخله من جهة بداية القراءة */
    draw(say: Element, column: Element, target: Element, [fx, py]: [number, number], beside: boolean) {
      const h = host.getBoundingClientRect(), a = last(say), c = column.getBoundingClientRect(), v = target.getBoundingClientRect(), n = (k: number) => k.toFixed(1);
      if (!a || !v.width) return p.hide();
      const y0 = a.y - h.top, y1 = v.top + py - h.top, x1 = (ctx.rtl ? v.right - fx : v.left + fx) - h.left;
      if (beside) { // الدليل بعد نهاية السطر
        const x0 = (ctx.rtl ? a.right : a.left) - h.left, edge = (ctx.rtl ? c.left - 10 : c.right + 10) - h.left;
        p.line(`M${n(x0)} ${n(y0)}H${n(edge)}L${n(x1)} ${n(y1)}`, x1, y1);
      } else {
        const x0 = (ctx.rtl ? a.right : a.left) - h.left, edge = (ctx.rtl ? c.right + 14 : c.left - 14) - h.left, low = Math.abs(edge - x0) > 14 ? 6 : 0;
        p.line(`M${n(x0)} ${n(y0)}${low ? `v${low}` : ''}H${n(edge)}V${n(y1)}H${n(x1)}`, x1, y1);
      }
    },
    hide: p.hide,
  };
}

// شمس بنغازي: موضعها الآن، وكيف تضيء المشاهد المجسّمة. وبعد الغروب يحلّ مكانها مصباح دافئ
/** ارتفاع الشمس واتجاهها فوق نقطة، بالدرجات. معادلات NOAA المختصرة، بدقة تكفي للظلال */
export function sunAt(date: Date, lon: number, lat: number) {
  const R = Math.PI / 180, d = +date / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = 23.439 * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), h = (280.46061837 + 360.98564736629 * d + lon) * R - ra;
  const alt = Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(lat * R) - Math.sin(lat * R) * Math.cos(h));
  return { alt: alt / R, az: (az / R + 360) % 360 };
}
export type Sun = ReturnType<typeof sunAt>;
export const BENGHAZI = [20.07, 32.12] as const;
const R = Math.PI / 180, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
const mix = (a: number[], b: number[], f: number) => a.map((v, i) => v + (b[i] - v) * f);
export const isNight = (d = new Date()) => sunAt(d, ...BENGHAZI).alt < 0;

/** ضوء مشهد: اتجاهه، ولونه، وقوة المباشر منه وقوة ما حوله نسبة إلى ضوء الصورة الثابتة */
export interface Light { dir: number[]; tint: number[]; sun: number; sky: number }
/** أدنى ارتفاع للشمس في المشهد، وأبعد ميل لها عن الجنوب، بالدرجات: ظل طويل، والواجهة تبقى مضاءة ومقروءة */
export const LOW = 19;
const SIDE = 62;
/** الشمال أبعد ما في المشهد والشرق عن يمين الناظر، في اللغتين. lamp: اتجاه المصباح ليلاً */
export function lightAt(date: Date, lamp: number[]): Light {
  const { alt, az } = sunAt(date, ...BENGHAZI), day = soft((alt + 3) / 6), low = 1 - soft((alt - 4) / 24);
  const h = Math.max(LOW, alt) * R, a = clamp(az, 180 - SIDE, 180 + SIDE) * R, to = [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)];
  return { dir: mix(lamp, to, day), tint: mix([1, 0.85, 0.66], mix([1, 1, 1], [1, 0.87, 0.7], low), day), sun: 0.86 + 0.14 * day, sky: 0.8 + 0.2 * day };
}
/** ينقل المشهد من ضوء صورته الثابتة إلى ضوء بنغازي الآن، مرة واحدة، ثم يسكن. dir: اتجاه الضوء في الصورة.
 *  step تعيد true حين يتغير الضوء. ومن يعود إلى صفحة تركها مفتوحة يجد الضوء قد تحرّك */
export function sunlight(dir: number[]) {
  const n = Math.hypot(...dir), lamp = dir.map((v) => v / n);
  let from: Light = { dir: lamp, tint: [1, 1, 1], sun: 1, sky: 1 }, to = from, now = from, f = 1, seen = 0;
  return {
    get now() { return now; },
    step(dt: number, still: boolean) {
      if (!dt) return false; // أول رسم يطابق الصورة التي حلّ محلها
      const t = Date.now();
      if (Math.abs(t - seen) > 3e5) { seen = t; from = now; to = lightAt(new Date(t), lamp); f = 0; }
      if (f === 1) return false;
      f = still ? 1 : Math.min(1, f + dt / 0.9);
      const e = soft(f), d = mix(from.dir, to.dir, e), l = Math.hypot(...d);
      now = { dir: d.map((v) => v / l), tint: mix(from.tint, to.tint, e), sun: from.sun + (to.sun - from.sun) * e, sky: from.sky + (to.sky - from.sky) * e };
      return true;
    },
  };
}

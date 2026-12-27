// ما تحتاجه كل ميزة: حالة الجهاز، واللغة، وتنظيف تلقائي عند مغادرة الصفحة
export interface Ctx {
  lang: 'ar' | 'en';
  rtl: boolean;
  /** هل الحركة مسموحة؟ (إعداد الجهاز أو زر الموقع) */
  motion: boolean;
  /** جهاز بمؤشر دقيق يدعم المرور فوق العناصر */
  hover: boolean;
  /** جهاز ضعيف أو وضع توفير البيانات */
  lite: boolean;
  /** يُلغى عند مغادرة الصفحة. مرّره إلى addEventListener */
  signal: AbortSignal;
  onDestroy(fn: () => void): void;
  destroy(): void;
  readonly dead: boolean;
}

export type Mount = (el: HTMLElement, ctx: Ctx) => void | Promise<void>;

export function createContext(): Ctx {
  const abort = new AbortController(), fns: (() => void)[] = [], root = document.documentElement, nav = navigator as any;
  return {
    lang: root.lang as 'ar' | 'en',
    rtl: root.dir === 'rtl',
    motion: root.classList.contains('motion'),
    hover: matchMedia('(hover: hover) and (pointer: fine)').matches,
    lite: !!nav.connection?.saveData || (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2,
    signal: abort.signal,
    onDestroy: (fn) => { abort.signal.aborted ? fn() : fns.push(fn); },
    destroy() {
      if (abort.signal.aborted) return;
      abort.abort();
      for (const f of fns.reverse()) try { f(); } catch (e) { console.error(e); }
    },
    get dead() { return abort.signal.aborted; },
  };
}

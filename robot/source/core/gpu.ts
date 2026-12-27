// هل في الجهاز بطاقة رسم؟ من يرسم المجسّم بالمعالج وحده فالبديل المسطّح أسرع عليه وأوضح. تُفحص مرة واحدة، وقبل تنزيل المكتبة
let known: boolean;

export function gpu() {
  if (known !== undefined) return known;
  const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!g) return (known = false);
  const name = String(g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER));
  g.getExtension('WEBGL_lose_context')?.loseContext();
  return (known = !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name));
}

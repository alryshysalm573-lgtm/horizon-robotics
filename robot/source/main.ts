// يشغّل طاولة الرحلة في index.html وar.html: <section class="cut cut--table">
import { createContext } from './core/context';
import mount from './cut/table';
const root = document.documentElement;
root.classList.add('js');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) root.classList.add('motion');
for (const el of document.querySelectorAll<HTMLElement>('.cut--table')) {
  const io = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { io.disconnect(); mount(el, createContext()); } }, { rootMargin: '900px 0px' });
  io.observe(el);
}

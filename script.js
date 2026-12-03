// Horizon Robotics: small extras on top of the HTML and CSS.
// If this file does not load, the page still shows everything normally.

// People who turned on "reduce motion" get no animation at all.
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- 1. Scroll reveal ----------
   Parts of the page fade up when they scroll into view. */

// 1a. The parts of the page we want to reveal.
const items = document.querySelectorAll(
  ".section-head, .about-text, .card, .member, .contact-buttons, .stat, .tl-item, .logo-loop"
);

// 1b. The observer: the browser calls this when an item enters the screen.
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible");    // CSS fades it in
      revealObserver.unobserve(entry.target);   // only once, then stop watching
    }
  });
}, { threshold: 0.15 }); // 15% of the item must be on screen

// 1c. Prepare each item that is still below the screen.
items.forEach((item, index) => {
  const alreadyOnScreen = item.getBoundingClientRect().top < window.innerHeight;
  if (reduceMotion || alreadyOnScreen) return; // leave it as it is

  item.classList.add("reveal-item");                     // CSS hides it, ready to fade in
  item.style.transitionDelay = (index % 3) * 100 + "ms"; // small stagger for rows
  revealObserver.observe(item);
});

/* ---------- 2. Count up ----------
   Numbers in the stats strip count from 0 when they come into view.
   The HTML already holds the final number, so nothing is lost without JS. */

// 2a. Animate one number, e.g. 0 -> 4,000 then add "+".
function countUp(el) {
  const target = Number(el.dataset.count);   // from data-count="4000"
  const suffix = el.dataset.suffix || "";    // from data-suffix="+"
  const duration = 1400;                     // milliseconds
  const start = performance.now();

  function frame(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);          // slows down at the end
    const value = Math.round(target * eased);
    el.textContent = value.toLocaleString("en-US") + suffix;
    if (progress < 1) requestAnimationFrame(frame);       // next frame until done
  }
  requestAnimationFrame(frame);
}

// 2b. Start counting when a number scrolls into view (once).
const countObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      countUp(entry.target);
      countObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.6 });

if (!reduceMotion) {
  document.querySelectorAll(".stat-num[data-count]").forEach((el) => countObserver.observe(el));
}

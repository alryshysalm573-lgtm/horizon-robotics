// Scroll reveal: parts of the page fade up when they scroll into view.
// Works on every phone (IntersectionObserver is supported everywhere).
// If this file does not load, the page simply shows everything normally.

// 1. The parts of the page we want to reveal.
const items = document.querySelectorAll(
  ".section-head, .about-text, .card, .member, .contact-buttons"
);

// 2. People who turned on "reduce motion" get no animation at all.
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// 3. The observer: the browser calls this when an item enters the screen.
const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible"); // CSS fades it in
      observer.unobserve(entry.target);      // only once, then stop watching
    }
  });
}, { threshold: 0.15 }); // 15% of the item must be on screen

// 4. Prepare each item that is still below the screen.
items.forEach((item, index) => {
  const alreadyOnScreen = item.getBoundingClientRect().top < window.innerHeight;
  if (reduceMotion || alreadyOnScreen) return; // leave it as it is

  item.classList.add("reveal-item");                   // CSS hides it, ready to fade in
  item.style.transitionDelay = (index % 3) * 100 + "ms"; // small stagger for rows
  observer.observe(item);
});

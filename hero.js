// Horizon Robotics: the entrance of the first screen.
// The two brackets of the logo run on their own ellipses and stop together, the star lights,
// we pass between them, and the headline opens out of the star.
// It only adds movement on top of a finished screen, and every part removes itself at the end:
// what stays is the untouched logo. Without this file, or with motion switched off, nothing is missing.
{
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const gate = document.querySelector(".gate");
  const $ = (s) => gate.querySelector(s);
  const view = $(".gate-view"), sign = $(".sign"), ring = $(".sign-ring"), star = $(".sign-star"), title = $("h1");
  const brand = document.querySelector(".nav-brand");

  const PASS = 1120;   // ms: the logo is whole and lit. A returning visitor starts here.
  const OUT = "cubic-bezier(.16,.84,.24,1)";
  const THROUGH = "cubic-bezier(.72,0,.1,1)";

  // A motor's speed: ramp up, run, ramp down, stop dead. No bounce.
  const servo = (() => {
    const up = 0.3, down = 0.42, steps = 520, points = 26;
    const smooth = (x) => x * x * (3 - 2 * x);
    const speed = (t) => (t < up ? smooth(t / up) : t > 1 - down ? smooth((1 - t) / down) : 1);
    const way = [0];
    for (let i = 0; i < steps; i++) way.push(way[i] + speed((i + 0.5) / steps));
    const list = Array.from({ length: points + 1 }, (_, i) => (way[(i / points) * steps] / way[steps]).toFixed(4));
    const easing = `linear(${list.join(", ")})`;
    return CSS.supports("transition-timing-function", easing) ? easing : "cubic-bezier(.6,0,.2,1)";
  })();

  // Along its own ellipse: undo the tilt and the flattening, turn, put both back. At 0 degrees this is nothing at all.
  const FLAT = 0.4955;
  const orbit = (tilt, deg) => `rotate(${-tilt}deg) scaleY(${FLAT}) rotate(${deg}deg) scaleY(${1 / FLAT}) rotate(${tilt}deg)`;

  // Where THROUGH is at time x: the star has to travel with the brackets before it opens.
  const through = (x) => {
    let low = 0, high = 1, t = x;
    for (let i = 0; i < 22; i++) {
      t = (low + high) / 2;
      if (3 * (1 - t) ** 2 * t * 0.72 + 3 * (1 - t) * t * t * 0.1 + t ** 3 < x) low = t; else high = t;
    }
    return 3 * (1 - t) * t * t + t ** 3;
  };

  let run = null;

  // Every row: part, keyframes, start, length, easing
  function rows() {
    const whole = Math.min(460, Math.max(170, Math.min(innerWidth * 0.56, view.clientHeight * 0.8)));
    const small = whole / sign.offsetWidth;   // the size at which the whole logo is on the screen
    const at = (t) => (t - 880) / 1000;
    const size = (t) => small + (1 - small) * through((t - 1140) / 740);
    return [
      [$(".sign-a"), [{ transform: orbit(41.8, -205) }, { transform: orbit(41.8, 0) }], 40, 960, servo],
      [$(".sign-b"), [{ transform: orbit(48.2, -205) }, { transform: orbit(48.2, 0) }], 40, 960, servo],
      [$(".sign-a"), [{ opacity: 0.5 }, { opacity: 1 }], 40, 720, "ease-in"],   // the piece at the back comes forward
      [ring, [{ opacity: 0 }, { opacity: 1 }], 40, 150, "linear"],
      [ring, [{ transform: `scale(${small})` }, { transform: "scale(1)" }], 1140, 740, THROUGH],
      [star, [
        { transform: `scale(${small * 0.16})`, easing: OUT },
        { transform: `scale(${small})`, offset: at(PASS) },
        ...[1140, 1200, 1260, 1300, 1340, 1380, 1410, 1440].map((t) => ({ transform: `scale(${size(t).toFixed(4)})`, offset: at(t) })),
        { transform: "scale(1.1, .03)", offset: at(1520) },   // a slit of light
        { transform: "scale(1.2, .01)" }
      ], 880, 1000, "linear"],
      [star, [{ opacity: 0 }, { opacity: 1, offset: at(980) }, { opacity: 1, offset: at(1510) }, { opacity: 0, offset: at(1570) }, { opacity: 0 }], 880, 1000, "linear"],
      [title, [{ transform: "scale(.82)" }, { transform: "none" }], 1490, 390, OUT],
      [title, [
        { clipPath: "inset(50% -12%)", visibility: "hidden" },
        { clipPath: "inset(49% -12%)", visibility: "visible", offset: 0.01 },
        { clipPath: "inset(-20% -12%)", visibility: "visible" }
      ], 1490, 300, "cubic-bezier(.35,.05,.3,1)"],
      [brand, [{ opacity: 0 }, { opacity: 1 }], 1580, 300, "linear"],
      [$(".gate-eyes"), [{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], 1560, 620, OUT]   // the light comes on inside
    ];
  }

  function stop() {
    if (!run) return;
    const parts = run;
    run = null;
    parts.forEach((a) => a.cancel());
    sign.classList.remove("is-crossing");
  }

  function play(from = 0) {
    stop();
    if (calm.matches) return;
    const parts = rows().map(([part, frames, delay, duration, easing]) => part.animate(frames, { delay, duration, easing, fill: "both" }));
    if (from) parts.forEach((a) => (a.currentTime = from));
    sign.classList.add("is-crossing");
    run = parts;
    Promise.all(parts.map((a) => a.finished)).then(() => { if (run === parts) stop(); }, () => {});
  }

  // On scroll we go on through the gate.
  let frame = 0;
  function scroll() {
    frame = 0;
    const p = Math.min(1, Math.max(0, scrollY / (gate.offsetHeight * 0.9)));
    if (p > 0) stop();   // never fight the visitor
    ring.style.transform = p && !calm.matches ? `scale(${1 + p * 0.55})` : "";
    title.style.transform = p && !calm.matches ? `translateY(${p * 46}px)` : "";
  }

  // The full entrance once; after that only the pass, in about a second.
  let seen = false;
  try { seen = localStorage.getItem("horizon-seen") === "1"; localStorage.setItem("horizon-seen", "1"); } catch { /* private mode: play it in full */ }

  // .wait is set in the head. If its 1.2 s are over, the finished screen is already up: leave it alone.
  if (root.classList.contains("wait") && getComputedStyle(sign).visibility === "hidden") play(seen ? PASS : 0);
  root.classList.remove("wait");
  scroll();
  addEventListener("scroll", () => { frame ||= requestAnimationFrame(scroll); }, { passive: true });
  view.addEventListener("click", () => { if (!run && scrollY < 8) play(); });   // touch the logo: it enters again
}

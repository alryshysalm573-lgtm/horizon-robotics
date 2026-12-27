// Horizon Robotics: small helpers on top of the HTML and CSS.
// If this file does not load, the menu, the profiles and the whole page still work.

/* ---------- 1. Menu and profiles ----------
   They open with plain links (#menu, #p-name) and CSS :target.
   Here we add what a dialog needs: Escape closes it, the keyboard stays
   inside it, the page behind stands still, and focus returns after it. */
const root = document.documentElement;
const phone = matchMedia("(max-width: 899px)");   // same width as the menu button in style.css
let open = null;     // the dialog on screen
let frozen = [];     // the parts of the page we switched off behind it

// The dialog named in the address, if there is one. On a wide screen #menu is just the top bar.
function wanted() {
  const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (!el) return null;
  return el.classList.contains("profile") || (el.id === "menu" && phone.matches) ? el : null;
}

function sync() {
  const next = wanted();
  if (next === open) return;
  const last = open;

  frozen.forEach((el) => (el.inert = false));
  frozen = [];
  if (last && last.id === "menu") ["role", "aria-modal", "aria-label"].forEach((name) => last.removeAttribute(name));

  open = next;
  root.classList.toggle("locked", Boolean(open));

  if (open) {
    if (open.id === "menu") {
      open.setAttribute("role", "dialog");
      open.setAttribute("aria-label", open.dataset.label);
    }
    open.setAttribute("aria-modal", "true");
    // switch off everything beside the dialog, level by level up to the body
    for (let el = open; el !== document.body; el = el.parentElement) {
      for (const other of el.parentElement.children) {
        if (other !== el && !other.inert) { other.inert = true; frozen.push(other); }
      }
    }
    const card = open.querySelector(".profile-card");
    if (card) card.scrollTop = 0;
    open.querySelector(".nav-close, .profile-close").focus({ preventScroll: true });
  } else if (last && !document.getElementById(location.hash.slice(1))) {
    // closed, not moved to a section: back to the link that opened it
    const opener = document.querySelector(`a[href="#${last.id}"]`);
    if (opener) opener.focus({ preventScroll: true });
  }
}

// Closing replaces the address, so the phone's Back button does not open the dialog again.
function close() {
  location.replace(open.querySelector(".nav-close, .profile-close").getAttribute("href"));
}

addEventListener("hashchange", sync);
phone.addEventListener("change", sync);
document.addEventListener("keydown", (event) => {
  if (open && event.key === "Escape") { event.preventDefault(); close(); }
});
document.addEventListener("click", (event) => {
  if (open && event.target.closest(".nav-close, .profile-close, .profile-backdrop")) { event.preventDefault(); close(); }
});
// A profile grows out of the card that was pressed: tell the CSS where that card is.
document.querySelector(".team-grid").addEventListener("click", (event) => {
  const link = event.target.closest(".member-link");
  if (!link) return;
  const card = document.querySelector(link.hash + " .profile-card");
  const from = link.querySelector("img").getBoundingClientRect();
  card.style.transition = "none";
  card.style.setProperty("--fx", from.left + from.width / 2 - innerWidth / 2 + "px");
  card.style.setProperty("--fy", from.top + from.height / 2 - innerHeight / 2 + "px");
  card.style.setProperty("--fs", "0.3");
  card.getBoundingClientRect();   // start from there, not from the last place
  card.style.transition = "";
});
sync();

/* ---------- 2. Supporters ----------
   Anything that keeps moving needs a way to stop it. */
const loop = document.querySelector(".sp-loop");
if (loop && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sp-pause";
  button.innerHTML = '<span class="icon"><span class="ln ic" aria-hidden="true"><i></i></span></span><span></span>';
  const label = button.lastElementChild;
  label.textContent = loop.dataset.pause;
  button.addEventListener("click", () => {
    const paused = loop.classList.toggle("is-paused");
    label.textContent = paused ? loop.dataset.play : loop.dataset.pause;
  });
  loop.after(button);
}

/* ---------- 3. Where you are ----------
   A .rail is a line with a bright part, or the star of our logo, at one item.
   seat() lays it along a row or a column of items; the CSS does the travelling. */
const rtl = root.dir === "rtl";
const ahead = rtl ? -1 : 1;
const still = matchMedia("(prefers-reduced-motion: reduce)");

function seat(rail, items, current, upright, width) {
  const box = rail.offsetParent || rail.parentElement;
  const start = (el) => (upright ? el.offsetTop : rtl ? box.clientWidth - el.offsetLeft - el.offsetWidth : el.offsetLeft);
  const size = (el) => (upright ? el.offsetHeight : el.offsetWidth);
  const last = items[items.length - 1];
  const from = start(items[0]);
  rail.style.setProperty("--from", from + "px");
  rail.style.setProperty("--len", start(last) + size(last) - from + "px");
  rail.style.setProperty("--p", current(start, size, from) + "px");
  rail.style.setProperty("--w", width(size) - 18 + "px");
}

const menu = document.getElementById("menu");
const links = [...menu.querySelectorAll('li > a[href^="#"]:not(.nav-close, .btn)')];
const sections = [...document.querySelectorAll("main > section")];   // the first one is the gate
let here = 0;

function showPlace() {
  const id = sections[here].id;
  const mark = (a) => (a.hash === "#" + id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  links.forEach(mark);
  // the line under the phone's top bar: the whole page, one step for each section
  const track = document.querySelector(".nav-rail");
  track.classList.toggle("is-on", here > 0);   // the first screen is the gate alone
  track.style.setProperty("--p", ((here + 0.5) / sections.length) * track.clientWidth + "px");
  // the line in the menu: under the link, or halfway between two links for a section that has none
  const at = links.findIndex((a) => a.hash === "#" + id);
  seat(menu.querySelector(".rail"), links, (start, size, from) => {
    const middle = (el) => start(el) + size(el) / 2 - from;
    if (at >= 0) return middle(links[at]);
    if (here === 0) return 9;
    return (middle(links[links.length - 2]) + middle(links[links.length - 1])) / 2;
  }, phone.matches, (size) => size(links[Math.max(0, at)]));
}

let middle = 0;       // the section that crosses the middle of the screen
let bottom = false;   // the footer is in view: the last section, however short it is
const place = () => {
  const next = bottom ? sections.length - 1 : middle;
  if (next === here) return;
  here = next;
  showPlace();
  // the star stretches along the line while it travels
  if (still.matches) return;
  for (const star of [".nav-rail i", phone.matches ? "" : "#menu .rail i"]) {
    if (star) document.querySelector(star).animate([{ scale: "1" }, { scale: "1.8 0.5", offset: 0.4 }, { scale: "1" }], { duration: 360, easing: "ease-in-out", pseudoElement: "::before" });
  }
};
const spy = new IntersectionObserver((entries) => {
  for (const entry of entries) if (entry.isIntersecting) middle = sections.indexOf(entry.target);
  place();
}, { rootMargin: "-45% 0px -54% 0px" });
sections.forEach((section) => spy.observe(section));
new IntersectionObserver(([entry]) => { bottom = entry.isIntersecting; place(); }, { threshold: 0.6 }).observe(document.querySelector(".site-footer"));
new ResizeObserver(showPlace).observe(menu);
document.fonts.ready.then(showPlace);

// Changing the language keeps you at the same section.
document.querySelector(".lang a").addEventListener("click", (event) => {
  event.currentTarget.hash = here ? sections[here].id : "";
});

/* ---------- 4. Logo places ----------
   The row already swipes. Here it gets names, two arrows, and a line that follows the finger. */
const gallery = document.querySelector(".gallery");
if (gallery) {
  const row = gallery.querySelector(".gallery-row");
  const slides = [...row.children];
  const tabs = document.createElement("div");
  tabs.className = "gallery-tabs";
  tabs.innerHTML = '<div class="gallery-names"><span class="rail" aria-hidden="true"><i></i></span></div>';
  const list = tabs.firstElementChild;
  const rail = list.firstElementChild;
  const step = () => slides[1].offsetLeft - slides[0].offsetLeft;   // negative in Arabic, like scrollLeft
  const go = (n) => row.scrollTo({ left: n * step(), behavior: still.matches ? "auto" : "smooth" });
  const names = slides.map((slide, n) => {
    const name = document.createElement("button");
    name.type = "button";
    name.textContent = slide.querySelector("h4").textContent;
    name.addEventListener("click", () => go(n));
    rail.before(name);
    return name;
  });
  const nav = document.createElement("div");
  nav.className = "gallery-nav";
  const arrows = [[gallery.dataset.prev, -1], [gallery.dataset.next, 1]].map(([label, by]) => {
    const arrow = document.createElement("button");
    arrow.type = "button";
    arrow.className = "icon";
    arrow.setAttribute("aria-label", label);
    arrow.innerHTML = '<span class="ln ic" aria-hidden="true"><i></i></span>';
    arrow.addEventListener("click", () => go(Math.max(0, Math.min(slides.length - 1, Math.round(at) + by))));
    nav.append(arrow);
    return arrow;
  });
  gallery.prepend(tabs);
  gallery.append(nav);

  let at = 0;
  let frame = 0;
  let shown = -1;
  const follow = () => {
    frame = 0;
    at = Math.max(0, Math.min(slides.length - 1, row.scrollLeft / step() || 0));
    const a = names[Math.floor(at)];
    const b = names[Math.ceil(at)];
    seat(rail, names, (start, size, from) => {
      const centre = (el) => start(el) + size(el) / 2 - from;
      return centre(a) + (centre(b) - centre(a)) * (at % 1);
    }, false, (size) => size(a) + (size(b) - size(a)) * (at % 1));
    // on a phone the names are wider than the screen: keep the bright part in the middle
    const p = parseFloat(rail.style.getPropertyValue("--p"));
    tabs.scrollLeft = (rtl ? -1 : 1) * (p - tabs.clientWidth / 2);
    const now = Math.round(at);
    if (now === shown) return;
    shown = now;
    names.forEach((name, n) => (n === now ? name.setAttribute("aria-current", "true") : name.removeAttribute("aria-current")));
    // aria-disabled, not disabled: the keyboard must not lose its place at the last picture
    arrows[0].setAttribute("aria-disabled", String(now === 0));
    arrows[1].setAttribute("aria-disabled", String(now === slides.length - 1));
  };
  const ask = () => { if (!frame) frame = requestAnimationFrame(follow); };
  row.addEventListener("scroll", ask, { passive: true });
  const sizes = new ResizeObserver(ask);
  sizes.observe(gallery);
  sizes.observe(names[0]);   // the web font arrives and the names change width
}

/* ---------- 5. Touch ----------
   A quick tap is shorter than one frame: keep the pressed look long enough to be seen. */
let pressed = null;
let since = 0;
document.addEventListener("pointerdown", (event) => {
  const el = event.button === 0 && event.target.closest("a, button");
  if (!el || el.disabled) return;
  pressed = el;
  since = performance.now();
  el.classList.add("is-down");
}, { passive: true });
for (const name of ["pointerup", "pointercancel", "dragstart"]) {
  document.addEventListener(name, () => {
    const el = pressed;
    pressed = null;
    // a cancel is a scroll that began on the button: let go at once
    if (el) setTimeout(() => el.classList.remove("is-down"), name === "pointerup" ? Math.max(0, 130 - (performance.now() - since)) : 0);
  }, { passive: true });
}

// Pressed, a sign leaves through the end of its place and comes in again from behind; the cup is lifted.
function run(el) {
  const sign = el.querySelector(".go i, .bot, .cup");
  if (!sign || still.matches) return;
  if (sign.matches(".cup")) {
    sign.animate([{ transform: "none" }, { transform: "translateY(-9px) rotate(-7deg)", offset: 0.35 }, { transform: "none" }], { duration: 480, easing: "ease-in-out" });
    return;
  }
  const bot = sign.matches(".bot");
  sign.animate([
    { transform: "none", easing: "cubic-bezier(0.5, 0, 0.9, 0.5)" },
    { transform: `translateX(${200 * ahead}%)`, offset: 0.45 },
    { transform: `translateX(${-120 * ahead}%)`, offset: 0.45, easing: "cubic-bezier(0.15, 0.7, 0.2, 1)" },
    { transform: "none" },
  ], bot ? { duration: 700, pseudoElement: "::after" } : 460);
}
document.addEventListener("click", (event) => {
  const el = event.target.closest("a, button");
  if (el) run(el);
});

// There is no hover on a phone: the support button moves its arrow once, when it arrives.
if (matchMedia("(hover: none)").matches) {
  const arrive = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      arrive.unobserve(target);
      setTimeout(run, 250, target);
    }
  }, { threshold: 1, rootMargin: "0px 0px -12% 0px" });
  document.querySelectorAll("main .btn-give").forEach((button) => arrive.observe(button));
}

/* ---------- 6. WhatsApp ----------
   The two pieces of the button stay together while WhatsApp opens. "Open" is said only after the phone or
   the browser really left this page; if nothing happened, the button goes back. */
const chat = document.querySelector("[data-done]");
if (chat) {
  const word = chat.querySelector(".btn-t");
  const first = word.textContent;
  const said = document.createElement("span");
  said.className = "vh";
  said.setAttribute("role", "status");
  chat.after(said);
  let timer = 0;
  const reset = () => {
    chat.classList.remove("is-busy", "is-ok");
    word.textContent = first;
    word.style.minWidth = said.textContent = "";
  };
  const left = () => {
    if (!chat.classList.contains("is-busy")) return;
    clearTimeout(timer);
    chat.classList.replace("is-busy", "is-ok");
    word.textContent = said.textContent = chat.dataset.done;
    if (!document.hidden) timer = setTimeout(reset, 3000);
  };
  chat.addEventListener("click", () => {
    clearTimeout(timer);
    reset();
    word.style.minWidth = word.offsetWidth + "px";
    chat.classList.add("is-busy");
    timer = setTimeout(reset, 4000);
  });
  addEventListener("blur", left);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return left();
    if (chat.classList.contains("is-ok")) { clearTimeout(timer); timer = setTimeout(reset, 3000); }
  });
}

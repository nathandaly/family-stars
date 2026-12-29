"use strict";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const main = $("main");
const reel = $("#reel");
const timeline = $("#timeline");
const player = $("#player");
const video = $("video");
const cards = $$(".memory");
const markers = $$(".year");
const favouriteButton = $("#favourites");
const gridButton = $("#grid");
const settingsDialog = $("#familySettings");
const storageKey = "little-orbits:favourites:" + location.pathname;

function readFavourites() {
  try {
    return new Set(JSON.parse(localStorage.getItem(storageKey) || "[]"));
  } catch {
    return new Set();
  }
}

const favourites = readFavourites();
let person = "all";
let savedOnly = false;
let gallery = false;
let current = $("[data-featured]");
let collection = cards;
let periods = new Map();
let stops = [];
const galaxy = $("#galaxy");
const skyView = createGalaxy(galaxy, card => {
  select(card);
  playCurrent();
});

function openPeriod(card) {
  select(card);
  skyView.open(periods.get(card.dataset.period), card);
  syncMotion();
}

galaxy.addEventListener("close", () => {
  syncMotion();
  current.querySelector(".explore")?.focus({preventScroll: true});
});

function pressed(button, state) {
  button.setAttribute("aria-pressed", String(state));
}

function filter() {
  collection = cards.filter(({dataset: {people, id}}) =>
    (person === "all" || people.split(" ").includes(person)) &&
    (!savedOnly || favourites.has(id))
  );
  periods = new Map();
  for (const card of collection) {
    const key = card.dataset.period;
    if (!periods.has(key)) periods.set(key, []);
    periods.get(key).push(card);
  }
  if (!collection.includes(current) && collection.length) {
    // Prefer the closest date instead of jumping to the start on every filter.
    const start = cards.indexOf(current);
    const remaining = new Set(collection);
    for (let n = 1; n < cards.length; n++) {
      if (remaining.has(cards[start - n])) { current = cards[start - n]; break; }
      if (remaining.has(cards[start + n])) { current = cards[start + n]; break; }
    }
  }
  render();
}

function render() {
  // Scrolling uses one cover per period. The grid and player retain every film.
  stops = Array.from(periods.values(), group =>
    group.includes(current) ? current : group.find(item => item.hasAttribute("data-featured")) || group[0]
  );
  const index = stops.indexOf(current);
  const empty = !collection.length;
  reel.hidden = empty;
  $("#empty").hidden = !empty;
  $("#empty h2").textContent = savedOnly ? "No favourites here yet" : "No memories here yet";
  $("#empty p").hidden = !savedOnly;
  timeline.hidden = empty || gallery;
  $("#hint").hidden = gallery || stops.length < 2;
  main.classList.toggle("gallery", gallery);
  pressed(gridButton, gallery);
  pressed(favouriteButton, savedOnly);
  for (const button of $$(".filters button")) pressed(button, button.dataset.person === person);

  const positions = new Map((gallery ? collection : stops).map((card, i) => [card, i - index]));
  for (const card of cards) {
    const offset = positions.get(card);
    card.hidden = offset === undefined;
    if (card.hidden) continue;
    if (gallery) delete card.dataset.side;
    else card.dataset.side = Math.max(-2, Math.min(2, offset));
    card.inert = !gallery && Math.abs(offset) > 1;
    const heart = card.querySelector(".heart");
    heart.hidden = !gallery && !!offset;
    pressed(heart, favourites.has(card.dataset.id));
    const count = periods.get(card.dataset.period).length;
    let explore = card.querySelector(".explore");
    if (!gallery && count > 1) {
      if (!explore) {
        explore = $("#exploreButton").content.firstElementChild.cloneNode(true);
        explore.onclick = () => openPeriod(card);
        card.append(explore);
      }
      explore.querySelector("span").textContent = count + " memories";
      explore.setAttribute("aria-label", "Explore " + count + " memories around " + card.querySelector("time").textContent);
    } else explore?.remove();
  }
  $("#timeline .previous").disabled = index <= 0;
  $("#timeline .next").disabled = index + 1 >= stops.length;
  drawYears();
  $("#announcement").textContent = empty ? "No matching memories" :
    gallery ? collection.length + " memories" :
    current.querySelector(".title").textContent + ", " + current.querySelector("time").textContent;
}

function select(card) {
  if (!card) return;
  current = card;
  render();
}

function step(delta) {
  const sequence = player.open ? playbackList() : stops;
  const item = sequence[sequence.indexOf(current) + delta];
  if (!item) return;
  const onCard = reel.contains(document.activeElement);
  select(item);
  if (player.open) playCurrent();
  else if (onCard) current.querySelector(".preview").focus({preventScroll: true});
}

function playbackList() {
  return galaxy.open ? skyView.films : collection;
}

function playCurrent() {
  const sequence = playbackList();
  $("#player .previous").disabled = current === sequence[0];
  $("#player .next").disabled = current === sequence.at(-1);
  if (galaxy.open) skyView.highlight(current);
  $("#nowPlaying").textContent = current.querySelector(".title").textContent;
  $("#recorded").textContent = current.querySelector("time").textContent;
  $(".error").hidden = true;
  video.poster = current.querySelector("img").src;
  video.src = current.dataset.video;
  if (!player.open) player.showModal();
  syncMotion();
  video.play().catch(error => {
    if (error.name === "NotAllowedError") video.focus();
    else if (error.name !== "AbortError") $(".error").hidden = false;
  });
}

video.addEventListener("error", () => {
  if (player.open && video.hasAttribute("src")) $(".error").hidden = false;
});
$("#player .close").onclick = () => player.close();
player.onclick = event => {
  if (event.target === player) player.close();
};
player.addEventListener("close", () => {
  video.pause();
  video.removeAttribute("src");
  video.load();
  syncMotion();
  const target = galaxy.open ? $("#starPreview") : current.querySelector(".preview");
  target.focus({preventScroll: true});
});

for (const card of cards) {
  const preview = card.querySelector(".preview");
  preview.onclick = () => {
    select(card);
    playCurrent();
  };
  const heart = card.querySelector(".heart");
  heart.onclick = () => {
    const id = card.dataset.id;
    if (favourites.has(id)) favourites.delete(id);
    else favourites.add(id);
    filter();
    try {
      localStorage.setItem(storageKey, JSON.stringify([...favourites]));
    } catch {
      $("#announcement").textContent = "Favourites are only available until you close this page.";
    }
    if (card.hidden) {
      const target = collection.length ? current.querySelector(".heart") : $("#reset");
      target.focus({preventScroll: true});
    }
  };
}

favouriteButton.onclick = () => { savedOnly = !savedOnly; filter(); };
gridButton.onclick = () => { gallery = !gallery; render(); };
$("#reset").onclick = () => {
  person = "all";
  savedOnly = false;
  filter();
  current.querySelector(".preview").focus({preventScroll: true});
};
$(".filters").onclick = event => {
  const button = event.target.closest("[data-person]");
  if (!button) return;
  person = button.dataset.person;
  filter();
};
$$(".previous").forEach(button => button.onclick = () => step(-1));
$$(".next").forEach(button => button.onclick = () => step(1));
for (const marker of markers) {
  marker.onclick = () => {
    const year = marker.dataset.year;
    const first = collection.find(item => item.dataset.year === year);
    const cover = current.dataset.year === year && periods.get(current.dataset.period).length > 1 ? current : first;
    if (periods.get(cover.dataset.period).length > 1) openPeriod(cover);
    else select(first);
  };
}

// x is a fraction of the rail. Only the light moves, so year labels and
// hit targets stay in place. Both the stars and the curve use the same drift.
const strand = $("#strand");
const upper = $("#upper");
const lower = $("#lower");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const tau = 2 * Math.PI;
const restingY = x => 30 - 8 * Math.sin(tau * 2 * x) + 4 * Math.sin(tau * x);
const breeze = (x, t) => 4 * Math.sin(tau * (1.6 * x - t / 10)) +
                         1.5 * Math.sin(tau * (2.4 * x - t / 6));
let stars = [];
let frame;
let lastFrame = 0;
let elapsed = 0;

function paintTrail(t) {
  const path = ["M", "M", "M"];
  for (let i = 0; i <= 64; i++) {
    const x = i / 64;
    const y = restingY(x) + breeze(x, t);
    const offset = 12 * Math.sin(tau * (1.4 * x - t / 18));
    const point = (x * 1000) + " ";
    path[0] += point + y.toFixed(2) + " ";
    path[1] += point + (30 + offset + breeze(x, t - 1)).toFixed(2) + " ";
    path[2] += point + (30 - offset + breeze(x, t + 1)).toFixed(2) + " ";
  }
  strand.setAttribute("d", path[0]);
  upper.setAttribute("d", path[1]);
  lower.setAttribute("d", path[2]);
  for (const {marker, x} of stars) {
    marker.style.setProperty("--drift", breeze(x, t).toFixed(2) + "px");
  }
}

function animate(now) {
  if (now - lastFrame >= 32) {
    elapsed += Math.min(now - lastFrame, 100) / 1000;
    lastFrame = now;
    paintTrail(elapsed);
  }
  frame = requestAnimationFrame(animate);
}

function syncMotion() {
  cancelAnimationFrame(frame);
  if (timeline.hidden || galaxy.open || player.open || settingsDialog.open || document.hidden) return;
  if (reducedMotion.matches) elapsed = 0;
  paintTrail(elapsed);
  if (!reducedMotion.matches) {
    lastFrame = performance.now();
    frame = requestAnimationFrame(animate);
  }
}
reducedMotion.addEventListener("change", syncMotion);
document.addEventListener("visibilitychange", syncMotion);

function drawYears() {
  if (timeline.hidden) return syncMotion();
  const firstByYear = new Map();
  for (const card of collection) {
    if (!firstByYear.has(card.dataset.year)) firstByYear.set(card.dataset.year, card);
  }
  const years = [...firstByYear.keys()];
  const selected = years.indexOf(current.dataset.year);
  const width = $("#rail").clientWidth;
  const limit = width < 330 ? 3 : width < 560 ? 5 : width < 1140 ? 7 : 9;
  const first = Math.max(0, Math.min(selected - Math.floor(limit / 2), years.length - limit));
  const visible = years.slice(first, first + limit);
  const pitch = Math.min(1 / visible.length, width < 560 ? .32 : .16);
  stars = [];
  for (const marker of markers) {
    const i = visible.indexOf(marker.dataset.year);
    marker.hidden = i < 0;
    if (marker.hidden) continue;
    if (marker.dataset.year === current.dataset.year) marker.setAttribute("aria-current", "date");
    else marker.removeAttribute("aria-current");
    const group = periods.get((marker.hasAttribute("aria-current") ? current : firstByYear.get(marker.dataset.year)).dataset.period);
    marker.classList.toggle("busy", group.length > 1);
    marker.title = group.length > 1 ? "Explore " + group.length + " memories" : "Jump to " + marker.dataset.year;
    const x = .5 + (i - (visible.length - 1) / 2) * pitch;
    marker.style.left = x * 100 + "%";
    marker.style.top = restingY(x) + "px";
    stars.push({marker, x});
  }
  syncMotion();
}

function decorate() {
  const sky = $("#sky");
  for (let i = 0; i < 64; i++) {
    const star = $(".eyebrow svg").cloneNode(true);
    star.style.left = Math.random() * 100 + "%";
    star.style.top = Math.random() * 100 + "%";
    star.style.setProperty("--tint", ["#ffc8e3", "#fff5ed", "#d6bcff"][i % 3]);
    star.style.setProperty("--size", 3 + 14 * Math.random() ** 3 + "px");
    star.style.setProperty("--period", 1.5 + Math.random() * 3 + "s");
    star.style.setProperty("--delay", -Math.random() * 7 + "s");
    sky.append(star);
  }
}

window.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target === video || settingsDialog.open) return;
  if (galaxy.open && !player.open) return;
  if (gallery && !player.open || !collection.length) return;
  if (event.key === "ArrowRight") step(1);
  if (event.key === "ArrowLeft") step(-1);
  if (player.open) return;
  if (event.key === "Home") select(stops[0]);
  if (event.key === "End") select(stops.at(-1));
  if (event.code === "Space" && event.target === document.body) {
    event.preventDefault();
    playCurrent();
  }
});

let wheelDelta = 0;
let lastWheel = 0;
let movedAt = 0;
window.addEventListener("wheel", event => {
  if (gallery || player.open || galaxy.open || settingsDialog.open || !collection.length || event.ctrlKey) return;
  const now = performance.now();
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (now - lastWheel > 170 || Math.sign(delta) !== Math.sign(wheelDelta)) wheelDelta = 0;
  lastWheel = now;
  if (now - movedAt < 380) return;
  wheelDelta += delta * (event.deltaMode === 0 ? 1 : 32);
  if (Math.abs(wheelDelta) >= 40) {
    step(Math.sign(wheelDelta));
    wheelDelta = 0;
    movedAt = now;
  }
}, {passive: true});

let start;
let dragged = false;
main.addEventListener("pointerdown", event => {
  dragged = false;
  if (!gallery && event.isPrimary && event.button === 0) start = event;
});
window.addEventListener("pointercancel", () => { start = null; });
window.addEventListener("pointerup", event => {
  if (!start || start.pointerId !== event.pointerId) return;
  const dx = event.clientX - start.clientX;
  const dy = event.clientY - start.clientY;
  start = null;
  if (Math.abs(dx) > Math.max(38, Math.abs(dy))) {
    dragged = true;
    step(dx < 0 ? 1 : -1);
  }
});
main.addEventListener("click", event => {
  if (dragged && event.detail) event.stopPropagation();
  dragged = false;
}, true);
decorate();
setupFamily(cards, () => {
  person = "all";
  filter();
});
filter();
new ResizeObserver(drawYears).observe($("#rail"));


"use strict";

// The field uses the already filtered cards. Only the highlighted poster
// is needed here. MP4 requests remain the player's responsibility.
function createGalaxy(dialog, play) {
  const field = $("#starField");
  const sky = $("#constellation");
  const pages = $("#starPages");
  const preview = $("#starPreview");
  const days = $("#days");
  const dateOf = card => card.querySelector("time").dateTime;
  const format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
  const short = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", timeZone: "UTC"
  });
  let films = [];
  let selected;
  let capacity = 0;
  let start = 0;
  let points = [];

  function open(group, cover) {
    const byDate = new Map();
    for (const card of group) {
      const day = dateOf(card);
      if (!byDate.has(day)) byDate.set(day, []);
      byDate.get(day).push(card);
    }
    const from = new Date(dateOf(group[0]));
    const to = new Date(dateOf(group.at(-1)));
    $("#periodTitle").textContent = format.formatRange(from, to);
    $("#periodCount").textContent = group.length + " memories";
    days.replaceChildren();
    days.hidden = byDate.size === 1;
    const choices = new Map([["all", group], ...byDate]);
    for (const [key, items] of choices) {
      const button = document.createElement("button");
      button.className = "glass";
      button.textContent = key === "all" ? "All days" : short.format(new Date(key));
      const count = document.createElement("small");
      count.textContent = items.length;
      button.append(count);
      pressed(button, key === "all");
      button.onclick = () => {
        for (const option of days.children) pressed(option, option === button);
        show(items, items.includes(selected) ? selected : items[0]);
      };
      days.append(button);
    }
    dialog.showModal();
    dialog.scrollTop = 0;
    show(group, cover);
  }

  function show(items, initial) {
    films = items;
    selected = initial;
    layout();
    highlight(initial);
  }

  function layout() {
    if (!dialog.open) return;
    const focused = sky.contains(document.activeElement);
    const w = field.clientWidth;
    const h = field.clientHeight;
    if (!w || !h) return;
    // Each star owns a cell with a 44px hit target. Overflow goes to
    // another patch of sky instead of shrinking or stacking targets.
    const cols = Math.max(1, Math.floor(w / 58));
    const rows = Math.max(1, Math.floor(.72 * h / 56));
    capacity = rows * cols;
    start = Math.floor(films.indexOf(selected) / capacity) * capacity;
    const page = films.slice(start, start + capacity);
    points = starPositions(w, h, page.length, cols, rows);
    drawMilkyWay(field.querySelector("canvas"), w, h, points);
    sky.replaceChildren();
    page.forEach((card, i) => {
      const {x, y} = points[i];
      const star = document.createElement("button");
      star.className = "filmStar";
      star.style.setProperty("--shine", card.style.getPropertyValue("--shine"));
      star.style.left = x + "px";
      star.style.top = y + "px";
      star.style.setProperty("--star-size", 20 + (i * 13 % 15) + "px");
      star.style.animationDelay = -(i * 1.74) + "s";
      star.append($(".eyebrow svg").cloneNode(true));
      star.setAttribute("aria-label", (i + start + 1) + ". " + card.querySelector(".preview").getAttribute("aria-label"));
      star.onpointerenter = event => { if (event.pointerType === "mouse") highlight(card); };
      star.onfocus = () => { if (star.matches(":focus-visible")) highlight(card); };
      star.onclick = event => {
        if (event.pointerType === "touch" && selected !== card) highlight(card);
        else play(card);
      };
      sky.append(star);
    });
    pages.hidden = films.length <= capacity;
    pages.querySelector("span").textContent = (start + 1) + "–" + (start + page.length) + " of " + films.length;
    pages.firstElementChild.disabled = start === 0;
    pages.lastElementChild.disabled = start + capacity >= films.length;
    markStar(focused);
  }

  function markStar(focus) {
    const active = films.indexOf(selected) - start;
    for (const [i, star] of [...sky.children].entries()) {
      star.tabIndex = i === active ? 0 : -1;
      if (i === active) star.setAttribute("aria-current", "true");
      else star.removeAttribute("aria-current");
    }
    if (focus) sky.children[active]?.focus({preventScroll: true});
  }

  function highlight(card) {
    const index = films.indexOf(card);
    if (index < 0) return;
    selected = card;
    if (index < start || index >= start + capacity) layout();
    else markStar(false);
    preview.querySelector("img").src = card.querySelector("img").src;
    for (const selector of [".title", "time", ".duration"]) {
      preview.querySelector(selector).textContent = card.querySelector(selector).textContent;
    }
    preview.querySelector("time").dateTime = dateOf(card);
    preview.setAttribute("aria-label", card.querySelector(".preview").getAttribute("aria-label"));
    $("#earlier").disabled = index === 0;
    $("#later").disabled = index === films.length - 1;
    $("#starStatus").textContent = (index + 1) + " of " + films.length + ", " + card.querySelector(".title").textContent;
  }

  function change(delta) {
    const next = films[films.indexOf(selected) + delta];
    if (next) highlight(next);
  }

  dialog.querySelector(".back").onclick = () => dialog.close();
  preview.onclick = () => play(selected);
  $("#earlier").onclick = () => change(-1);
  $("#later").onclick = () => change(1);
  pages.firstElementChild.onclick = () => highlight(films[start - capacity]);
  pages.lastElementChild.onclick = () => highlight(films[start + capacity]);
  dialog.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") change(-1);
    else if (event.key === "ArrowRight") change(1);
    else if (event.key === "Home") highlight(films[0]);
    else if (event.key === "End") highlight(films.at(-1));
    else return;
    event.preventDefault();
    markStar(true);
  });
  new ResizeObserver(layout).observe(field);
  return {open, highlight, get films() { return films; }};
}

// Stable positions make it possible to find a film again after playback.
function band(x) {
  return .5 + .13 * Math.cos(Math.PI * x) - .035 * Math.sin(2 * Math.PI * x);
}

function starPositions(width, height, n, maxCols, maxRows) {
  const points = [];
  const cols = Math.min(n, maxCols, Math.max(Math.ceil(n / maxRows),
    Math.ceil(Math.sqrt(n * width / (.7 * height)))));
  const dx = width / cols;
  for (let c = 0; c < cols; c++) {
    const rows = Math.round((c + 1) * n / cols) - points.length;
    const dy = .72 * height / rows;
    for (let r = 0; r < rows; r++) {
      const i = points.length;
      const x = (c + .5) * dx + Math.sin(i * 7.3) * (dx - 46) * .32;
      const y = height * band((c + .5) / cols) + (r + .5 - rows / 2) * dy +
        Math.cos(i * 8.6 + 1) * (dy - 46) * .40;
      points.push({x, y});
    }
  }
  return points;
}

function drawMilkyWay(canvas, w, h, points) {
  const ratio = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  let seed = 52;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Paint a pair of soft dust lanes under the interactive stars, once per layout.
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 90; i++) {
    const x = random();
    const y = h * (band(x) + .09 * (random() - .5));
    const radius = (.08 + random() * .35) * h;
    const color = x < .52 ? "150,96,255" : "255,118,199";
    const glow = ctx.createRadialGradient(x*w, y, 0, x*w, y, radius);
    glow.addColorStop(0, "rgba(" + color + ",.035)");
    glow.addColorStop(1, "rgba(" + color + ",0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x*w - radius, y - radius, radius * 2, radius * 2);
  }
  ctx.fillStyle = "#fff0fc";
  for (let i = 0; i < w * 10; i++) {
    const x = random();
    const gap = (random() + random() + random() - 1.5) * (.07 + .32 * random());
    const y = band(x) + gap + Math.sin(13 * x) * .06;
    const size = .4 + random() ** 6 * 1.65;
    ctx.globalAlpha = (.08 + random() * .55) * Math.max(0, 1 - Math.abs(gap * 2));
    ctx.fillRect(x*w, y*h, size, size);
  }
  ctx.globalAlpha = .35;
  ctx.strokeStyle = "#f6c4ff";
  ctx.lineWidth = .85;
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.stroke();
}

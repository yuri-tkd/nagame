// DEEPER - the "Go deeper" view. It slides up over the last recap screen, in the same tab.
// Three tabs with two cards each. A card shows the month week by week; click it to see every day.
// Everything is drawn from what is saved on this computer. Nothing is sent anywhere.

// Each color comes with a light version: [strong, light]
const DEEPER_RED = ["#9e3b40", "#d9a9a6"], DEEPER_GREEN = ["#4d7c42", "#b9c48a"], DEEPER_NAVY = ["#26375a", "#aab3c6"], DEEPER_GOLD = ["#c98a12", "#f1d38e"];
const DEEPER_TIME_COLORS = ["#4d7c42", "#e8ae2e", "#9e3b40", "#26375a"]; // morning, afternoon, evening, late night
const DEEPER_GENRE_COLORS = ["#26375a", "#e8ae2e", "#4d7c42", "#9e3b40"], DEEPER_OTHER = "#c9b48c";
const DEEPER_NONE = "#cfc8bb"; // days and weeks with nothing
const DEEPER_TABS = { Progress: ["minimum", "cleared"], Attention: ["percent", "longest"], Habits: ["when", "what"] };

let deeperBox = null;
let deeperDays = [];       // every day since day one, up to the end of this recap
let deeperMonth = "";      // "2026-12", the month of this recap
let deeperTab = "Progress";
let deeperOpen = null;     // { name, side } while a daily graph is open
let countsCleared = false;

const lengthText = s => s >= 60 ? Math.round(s / 60) + "m" : Math.round(s) + "s";
const sum = list => list.reduce((a, b) => a + b, 0);
const share = (part, whole) => whole ? Math.round(part / whole * 100) : 0;
const dayText = date => date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

const monthDays = () => deeperDays.filter(d => recapMonthOf(d.date) === deeperMonth);
const monthWeeks = () => {
  const [year, month] = deeperMonth.split("-").map(Number);
  const count = Math.ceil(new Date(year, month, 0).getDate() / 7); // 4 or 5
  const days = monthDays();
  return Array.from({ length: count }, (_, i) => days.filter(d => Math.ceil(d.date.getDate() / 7) === i + 1));
};
const percentOf = list => { const started = sum(list.map(d => d.started)); return started ? share(sum(list.map(d => d.parts)), started) : null; };

// Your 4 biggest genres this month, then "Other" for the rest
function genreParts() {
  const top = topGenres(monthDays());
  const seconds = d => {
    const list = top.map(name => d.genres[name] || 0);
    return list.concat(Math.max(0, d.seconds - sum(list)));
  };
  return { names: top.concat("Other"), colors: top.map((_, k) => DEEPER_GENRE_COLORS[k]).concat(DEEPER_OTHER), seconds: seconds };
}
const timeParts = () => ({ names: DEEPER_TIMES, colors: DEEPER_TIME_COLORS, seconds: d => d.times });

// ---------- THE SIX CARDS ----------
function weekBars(values, colors) {
  const step = 456 / values.length, most = Math.max(...values.map(v => v || 0));
  const last = values.reduce((found, v, i) => v ? i : found, -1);
  let art = "";
  values.forEach(function (v, i) {
    const h = v ? Math.max(30, v / most * 130) : 10;
    art += `<rect x="${i * step}" y="${140 - h}" width="${step - 20}" height="${h}" rx="${v ? 18 : 5}" fill="${!v ? DEEPER_NONE : colors[i === last ? 0 : 1]}"/>` +
      `<text x="${i * step + (step - 20) / 2}" y="166" text-anchor="middle">Week ${i + 1}</text>`;
  });
  return `<svg viewBox="0 0 452 172" aria-hidden="true">${art}</svg>`;
}

function shareRows(parts) {
  const days = monthDays();
  const totals = parts.names.map((_, k) => sum(days.map(d => parts.seconds(d)[k])));
  const whole = sum(totals);
  const rows = parts.names.map((name, k) => ({ name: name, percent: share(totals[k], whole), color: parts.colors[k], seconds: totals[k] }))
    .filter(r => r.seconds > 0).sort((a, b) => b.seconds - a.seconds).slice(0, 4);
  return { rows: rows, html: rows.map(r => `<span class="share"><span><span>${safe(r.name)}</span><span>${r.percent}%</span></span>` +
    `<i style="width: ${Math.max(3, r.percent)}%; background: ${r.color}"></i></span>`).join("") };
}

// Returns { title, big, line, chart, color }. A card with no "big" has nothing to open yet.
function cardInfo(name) {
  const days = monthDays(), weeks = monthWeeks();
  const nothing = title => ({ title: title, line: "Nothing here yet.", color: DEEPER_RED });
  if (name === "minimum") {
    const list = days.map(d => d.minimum).filter(Boolean);
    if (!list.length) return nothing("Your minimum.");
    const from = list[0], to = list[list.length - 1];
    return { title: to > from ? "Your videos are getting longer." : "Your minimum.", big: recapTime(to), color: DEEPER_RED,
      line: `is your minimum now. ${to > from ? `You started the month at ${recapTime(from)}.` : ""}`,
      chart: weekBars(weeks.map(w => w.map(d => d.minimum).filter(Boolean).pop() || 0), DEEPER_RED) };
  }
  if (name === "cleared") {
    const title = "Nagame had your back.";
    // People who agreed before version 1.3 choose this themselves, because it saves something new
    if (!countsCleared) return { title: title, color: DEEPER_NAVY, ask: true,
      line: "Nagame can count the short videos it hides. It saves only the number for each day, on this computer." };
    const total = sum(days.map(d => d.cleared || 0));
    if (!total) return { title: title, color: DEEPER_NAVY, line: "Counting has started. Your first number shows up after Nagame hides a video." };
    return { title: title, big: String(total), color: DEEPER_NAVY, line: `short ${total === 1 ? "video" : "videos"} cleared out of your way this month.`,
      chart: weekBars(weeks.map(w => sum(w.map(d => d.cleared || 0))), DEEPER_NAVY) };
  }
  if (name === "percent") {
    const all = percentOf(days);
    if (all === null) return nothing("How far you get.");
    const list = weeks.map(percentOf), seen = list.filter(v => v !== null);
    return { title: seen.length > 1 && seen[seen.length - 1] > seen[0] ? "You're staying with videos longer." : "How far you get.",
      big: all + "%", color: DEEPER_GOLD, line: "of each video you watched this month, on average.", chart: weekBars(list, DEEPER_GOLD) };
  }
  if (name === "longest") {
    const most = Math.max(0, ...days.map(d => d.longest || 0));
    if (!most) return nothing("Your longest video.");
    return { title: "Your longest video.", big: lengthText(most), color: DEEPER_GREEN, line: "is the longest one you finished this month.",
      chart: weekBars(weeks.map(w => Math.max(0, ...w.map(d => d.longest || 0))), DEEPER_GREEN) };
  }
  const when = name === "when";
  const shares = shareRows(when ? timeParts() : genreParts());
  if (!shares.rows.length) return nothing(when ? "When you watch." : "What you watch.");
  const top = shares.rows[0], color = [top.color === DEEPER_OTHER ? "#6b5646" : top.color];
  const time = top.name.toLowerCase();
  return {
    title: when ? `You're ${/^[aeiou]/.test(time) ? "an" : "a"} ${time} watcher.` : top.name === "Other" ? "A bit of everything." : `${safe(top.name)} was your thing.`,
    big: top.percent + "%", color: color, chart: shares.html,
    line: when ? `of your watch time this month was ${time === "late night" ? "late at night" : "in the " + time}.` : `of your watch time this month${top.name === "Other" ? " was other things" : ""}.`
  };
}

function cardHtml(name, side) {
  const c = cardInfo(name);
  const inside = `<span class="title">${c.title}</span>` +
    (c.big ? `<span class="big" style="color: ${c.color[0]}">${c.big}</span>` : "") +
    `<span class="line">${c.line}</span>${c.chart || ""}`;
  if (c.big) return `<button type="button" class="card" data-open="${name}" data-side="${side}">${inside}<span class="more">See daily &#8250;</span></button>`;
  return `<div class="card">${inside}${c.ask ? '<button type="button" class="count">Start counting</button>' : ""}</div>`;
}

// ---------- THE DAILY GRAPH ----------
// One entry per day: { date, value (null = nothing that day), text, say, color }
function dailyInfo(name) {
  let days = monthDays();
  const one = (title, colors, value, show, none) => ({ title: title, colors: colors,
    days: days.map(function (d) {
      const v = value(d);
      return { date: d.date, value: v, text: v === null ? "–" : show(v), say: v === null ? none : "", color: colors[1], strong: colors[0] };
    }) });
  if (name === "minimum") return one("Your minimum, day by day.", DEEPER_RED, d => d.minimum || null, recapTime, "no minimum yet");
  if (name === "cleared") {
    days = days.slice(Math.max(0, days.findIndex(d => d.cleared !== null))); // starts when counting started
    return one("Cleared each day.", DEEPER_NAVY, d => d.cleared || null, String, "nothing hidden");
  }
  if (name === "percent") return one("How much of each video.", DEEPER_GOLD, d => percentOf([d]), v => v + "%", "nothing watched");
  if (name === "longest") return one("Longest video each day.", DEEPER_GREEN, d => d.longest, lengthText, "nothing finished");
  const when = name === "when", parts = when ? timeParts() : genreParts();
  return {
    title: when ? "When you watched." : "What you watched.", colors: ["#33241a"],
    key: parts.names.map((n, k) => ({ name: n, color: parts.colors[k] })).filter((_, k) => days.some(d => parts.seconds(d)[k] > 0)),
    days: days.map(function (d) {
      if (!d.seconds) return { date: d.date, value: null, text: "–", say: "nothing watched" };
      const list = parts.seconds(d);
      let k = list.indexOf(Math.max(...list));
      // For genres, a day shows its biggest named one. "Other" only when nothing else was watched.
      const named = list.slice(0, -1);
      if (!when && Math.max(0, ...named) > 0) k = named.indexOf(Math.max(...named));
      const word = parts.names[k].toLowerCase();
      return { date: d.date, value: d.seconds, color: parts.colors[k], strong: parts.colors[k],
        text: list[k] < 60 ? "<1m" : lengthText(list[k]),
        say: when ? (k === 3 ? "late at night" : "in the " + word) : "of " + parts.names[k] };
    })
  };
}

function dailyHtml(info) {
  const count = info.days.length, step = 1080 / Math.max(count, 7); // the bars fill the box
  const most = Math.max(1, ...info.days.map(d => d.value || 0));
  let art = "";
  info.days.forEach(function (d, i) {
    const none = d.value === null, h = none ? 10 : Math.max(14, d.value / most * 230);
    const wide = none ? 8 : Math.min(84, step - 7), x = i * step + 1;
    art += `<g data-day="${i}"><rect x="${x}" y="0" width="${step}" height="256" fill="transparent"/>` +
      `<rect class="guide" x="${x + step / 2}" y="0" width="1" height="250" fill="#cdb791"/>` +
      `<rect class="bar" x="${x + (step - wide) / 2}" y="${250 - h}" width="${wide}" height="${h}" rx="${none ? 4 : 8}" fill="${none ? DEEPER_NONE : d.color}"/></g>`;
  });
  const first = info.days[0].date, end = (count - 1) * step + step;
  art += `<text x="1" y="278">${dayText(first)}</text>` +
    (count > 3 ? `<text x="${end}" y="278" text-anchor="end">${dayText(info.days[count - 1].date)}</text>` : "");
  return art;
}

function pickDay(i, pointing) {
  const info = deeperOpen.info, d = info.days[i];
  const today = deeperDayName(d.date) === deeperDayName(new Date());
  const date = d.date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const big = deeperBox.querySelector(".daily .big");
  big.textContent = d.text;
  big.style.color = d.value === null ? "#8f877a" : info.key ? d.strong : info.colors[0];
  deeperBox.querySelector(".daily .say").textContent = [d.say, today ? "today, " + date : date].filter(Boolean).join(", ");
  deeperBox.querySelectorAll(".daily g").forEach(function (g, j) {
    const day = info.days[j], bar = g.querySelector(".bar");
    g.querySelector(".guide").style.display = pointing && j === i ? "" : "none";
    if (day.value === null) bar.setAttribute("fill", j === i && pointing ? "#8f877a" : DEEPER_NONE);
    else bar.setAttribute("fill", !info.key && j === i ? day.strong : day.color);
    bar.setAttribute("fill-opacity", info.key && pointing && j !== i ? 0.55 : 1);
  });
}

// ---------- SHOWING IT ----------
function showDeeper() {
  for (const button of deeperBox.querySelectorAll("[data-group]")) button.setAttribute("aria-pressed", String(button.dataset.group === deeperTab));
  const cards = deeperBox.querySelector(".cards"), daily = deeperBox.querySelector(".daily");
  cards.hidden = Boolean(deeperOpen);
  daily.hidden = !deeperOpen;
  if (!deeperOpen) {
    cards.innerHTML = DEEPER_TABS[deeperTab].map(cardHtml).join("");
    return;
  }
  const info = deeperOpen.info = dailyInfo(deeperOpen.name);
  daily.dataset.side = deeperOpen.side;
  daily.querySelector("h2").textContent = info.title;
  daily.querySelector(".key").innerHTML = (info.key || []).map(k => `<span><i style="background: ${k.color}"></i>${safe(k.name)}</span>`).join("");
  const svg = daily.querySelector("svg");
  svg.innerHTML = dailyHtml(info);
  svg.setAttribute("aria-label", `${info.title} Use the left and right arrow keys to move between days.`);
  deeperOpen.day = info.days.length - 1;
  pickDay(deeperOpen.day, false);
}

function closeDaily() {
  const name = deeperOpen.name;
  deeperOpen = null;
  showDeeper();
  const card = deeperBox.querySelector(`[data-open="${name}"]`);
  if (card) card.focus({ preventScroll: true, focusVisible: false });
}

function buildDeeper() {
  deeperBox = document.createElement("div");
  deeperBox.className = "deeper";
  deeperBox.inert = true;
  deeperBox.innerHTML =
    `<div class="deeper-page">
      <header><button type="button" class="back">Back to recap</button><h1 tabindex="-1">Your ${recap.name}</h1>
        <button type="button" class="done">Done</button></header>
      <nav aria-label="Charts">${Object.keys(DEEPER_TABS).map(n => `<button type="button" data-group="${n}">${n}</button>`).join("")}</nav>
      <div class="cards"></div>
      <section class="daily" hidden>
        <h2></h2>
        <p class="number" aria-live="polite"><span class="big"></span><span class="say"></span></p>
        <p class="key"></p>
        <p class="hint">Point at a day to see its number.</p>
        <svg viewBox="0 0 1082 290" role="img" tabindex="0"></svg>
        <button type="button" class="shut">&#8249; Back</button>
      </section>
    </div>`;
  document.body.append(deeperBox);

  deeperBox.addEventListener("click", function (event) {
    const button = event.target.closest("button");
    if (deeperOpen) {
      const day = event.target.closest("[data-day]");
      if (day) return pickDay(deeperOpen.day = Number(day.dataset.day), true); // touch screens
      if (!button && !event.target.closest(".daily")) return closeDaily();      // a click outside closes it
    }
    if (!button) return;
    if (button.dataset.group) { deeperTab = button.dataset.group; deeperOpen = null; showDeeper(); }
    if (button.dataset.open) {
      deeperOpen = { name: button.dataset.open, side: button.dataset.side };
      showDeeper();
      deeperBox.querySelector(".shut").focus({ preventScroll: true, focusVisible: false });
    }
    if (button.classList.contains("shut")) closeDaily();
    if (button.classList.contains("back")) closeDeeper();
    if (button.classList.contains("done")) finish();
    if (button.classList.contains("count")) {
      countsCleared = true;
      chrome.storage.local.set({ countsCleared: true });
      showDeeper();
    }
  });
  const svg = deeperBox.querySelector(".daily svg");
  svg.addEventListener("pointermove", function (event) {
    const day = event.target.closest("[data-day]");
    if (day) pickDay(deeperOpen.day = Number(day.dataset.day), true);
  });
  svg.addEventListener("pointerleave", function (event) {
    if (event.pointerType === "mouse" && deeperOpen) pickDay(deeperOpen.day = deeperOpen.info.days.length - 1, false);
  });
  addEventListener("keydown", function (event) {
    if (deeperBox.inert) return;
    if (event.key === "Escape") deeperOpen ? closeDaily() : closeDeeper();
    const move = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (deeperOpen && move) {
      deeperOpen.day = Math.max(0, Math.min(deeperOpen.info.days.length - 1, deeperOpen.day + move));
      pickDay(deeperOpen.day, true);
    }
  });
}

function openDeeper() {
  if (!deeperBox) buildDeeper();
  deeperOpen = null;
  showDeeper();
  deeperBox.scrollTop = 0;
  deeperBox.offsetHeight; // lets the browser notice the starting place, so it slides
  deeperBox.inert = false;
  stage.inert = true;
  deeperBox.classList.add("open");
  deeperBox.querySelector("h1").focus({ preventScroll: true });
}

function closeDeeper() {
  deeperBox.classList.remove("open");
  deeperBox.inert = true;
  stage.inert = false;
  const button = stage.querySelector("button");
  if (button) button.focus({ preventScroll: true, focusVisible: false });
}

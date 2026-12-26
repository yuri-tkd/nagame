// RECAP - shows the monthly recap, one screen at a time.
// recap.html?month=2026-12            the finished recap
// recap.html?month=2026-12&preview=1  a look at the month so far (from the settings page)

const stage = document.getElementById("stage");
const address = new URLSearchParams(location.search);
const preview = address.get("preview") === "1";
let recap = null;
let screens = [];
let current = 0;
let slimeFrames = null;          // worked out in the background while you read the first screens
let stopSlimes = function () {};

// Video titles come from YouTube, so special letters are made safe before showing them
function safe(text) {
  const box = document.createElement("span");
  box.textContent = text;
  return box.innerHTML;
}

const heading = (text, size) => `<h1 style="font-size: ${size || 36}px">${text}</h1>`;
const text = (words, size) => `<p class="text" style="font-size: ${size || 16}px">${words}</p>`;

// ---------- SCREEN 1: the month, filling in day by day ----------
function calendarScreen() {
  const rows = Math.ceil((recap.firstWeekday + recap.daysInMonth) / 7);
  const gap = rows > 5 ? 37 : 43, r = rows > 5 ? 16 : 18;
  const colors = [["#fbf3df", "#33241a"], ["#e2702c", "#33241a"], ["#9e3b40", "#ffffff"], ["#4d7c42", "#ffffff"], ["#6b4a33", "#ffffff"], ["#fbf3df", "#33241a"]];
  let picture = `<svg role="img" aria-label="You watched on ${recap.days.size} days of ${recap.name}" width="344" height="240" viewBox="0 0 344 240">`;
  "SMTWTFS".split("").forEach(function (letter, i) {
    picture += `<text x="${24.5 + i * 49.2}" y="14" text-anchor="middle" font-size="12" font-weight="700" fill="#33241a">${letter}</text>`;
  });
  for (let day = 1; day <= recap.daysInMonth; day++) {
    const place = day - 1 + recap.firstWeekday;
    const row = Math.floor(place / 7), x = 24.5 + (place % 7) * 49.2, y = 44 + row * gap;
    const watched = recap.days.has(day);
    const [fill, ink] = watched ? colors[row] : ["rgba(51,36,26,0.09)", "rgba(51,36,26,0.62)"];
    picture += `<g style="transform-box: fill-box; transform-origin: 50% 50%; animation: pop 0.45s cubic-bezier(.3,1.7,.5,1) ${(0.7 + day * 0.06).toFixed(2)}s both">` +
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="${ink}">${day}</text></g>`;
  }
  return heading(recap.finished ? "A month of paying attention." : `${recap.name} so far.`, 44) +
    text("Here is what changed while you weren't watching the numbers.", 17) + picture + "</svg>";
}

// ---------- SCREEN 2: the minimum, growing like a dandelion ----------
function growthWords() {
  const first = recap.steps[0], last = recap.steps[recap.steps.length - 1];
  if (!last) return ["You're just getting started.", "Your first step comes after 10 videos."];
  if (first === last) {
    return last >= 600
      ? ["You're at 10 minutes. That's the top.", "Nothing shorter is recommended to you."]
      : ["You took your first step.", "Your shortest video is now " + recapTimeInWords(last) + "."];
  }
  const times = last / first;
  const grew = times >= 1.5
    ? (times >= 10 ? Math.round(times) : Number(times.toFixed(1))) + " times longer."
    : recapTimeInWords(last - first) + " longer.";
  return ["Your shortest video got " + grew, "From " + recapTimeInWords(first) + " to " + recapTimeInWords(last) + "."];
}

function growthScreen() {
  const steps = recap.steps.length ? recap.steps : [0];
  const plan = [ // which plants, how tall, which colors: for 1, 2, 3 or 4 steps
    [["bud", 62, "#e8ae2e"]],
    [["leaves", 46, "#e8ae2e"], ["puff", 118, "#4d7c42"]],
    [["leaves", 34, "#e8ae2e"], ["flower", 80, "#e2702c"], ["puff", 130, "#4d7c42"]],
    [["leaves", 34, "#e8ae2e"], ["bud", 62, "#e2702c"], ["flower", 94, "#b9c48a"], ["puff", 130, "#4d7c42"]]
  ][steps.length - 1];
  const sizes = { leaves: 0.8, bud: 0.9, flower: 1.0, puff: 1.1 };
  const width = steps.length > 2 ? 344 / steps.length : 104, left = (344 - width * steps.length) / 2;
  let picture = `<svg role="img" aria-label="Your minimum length: ${steps.map(recapTimeInWords).join(", then ")}" width="344" height="240" viewBox="0 0 344 240">`;
  let labels = "";
  plan.forEach(function ([plant, height, color], i) {
    const x = left + i * width, middle = x + width / 2;
    picture += `<rect x="${x}" y="${240 - height}" width="${width + 0.8}" height="${height}" fill="${color}" style="transform-box: fill-box; transform-origin: 50% 100%; animation: grow 0.7s ease ${0.4 + i * 0.25}s both"/>`;
    picture += `<g transform="translate(${middle} ${240 - height}) scale(${sizes[plant]})"><g style="transform-box: fill-box; transform-origin: 50% 100%; animation: pop 0.8s ease ${0.9 + i * 0.3}s both">` +
      `<g style="transform-box: fill-box; transform-origin: 50% 100%; animation: sway ${3.5 + i * 0.1}s ease-in-out ${0.9 + i * 0.3}s infinite">${RECAP_ART["dandelion_" + plant]}</g></g></g>`;
    if (steps[i]) labels += `<text x="${middle}" y="228" text-anchor="middle" font-size="15" font-weight="700" fill="${color === "#4d7c42" ? "#ffffff" : "#33241a"}" style="animation: veil 0.6s ease ${1.1 + i * 0.3}s both">${recapTime(steps[i])}</text>`;
  });
  const [title, line] = growthWords();
  return heading(title) + text(line) + picture + labels + "</svg>";
}

// ---------- SCREEN 3: drumroll, then the longest video ----------
const BURST = 2.4; // seconds until the bamboo shoot bursts out
function longestScreen() {
  const video = recap.longest, time = recapTime(video.length_seconds);
  const date = new Date(video.first_watched);
  const day = RECAP_MONTHS[date.getMonth()].slice(0, 3) + " " + date.getDate();
  const star = '<path d="M0 -13Q1.5 -1.5 13 0Q1.5 1.5 0 13Q-1.5 1.5 -13 0Q-1.5 -1.5 0 -13Z" fill="#ffffff" style="animation: glint 2.6s ease-in-out ';
  const size = time.length > 5 ? 74 : 96;
  return `<p class="pop" style="--at: ${BURST + 0.25}s; margin: 0; font-size: 18px">The longest video you finished</p>
    <div class="time pop" style="--at: ${BURST + 0.45}s"><p style="font-size: ${size}px">${time}</p>
      <svg aria-hidden="true" width="28" height="28" viewBox="-14 -14 28 28" style="right: -18px; top: -6px">${star}3.9s infinite both"/></svg>
      <svg aria-hidden="true" width="28" height="28" viewBox="-14 -14 28 28" style="left: -12px; bottom: 2px">${star}4.6s infinite both"/></svg></div>
    ${RECAP_ART.bamboo}
    <div class="paper pop" style="--at: ${BURST + 0.7}s"><h2>${safe(video.title || "A video")}</h2><p>${safe(video.genre || "Other")}, watched on ${day}</p></div>`;
}

// ---------- SCREEN 4: what that time is like in real life ----------
function compareScreen() {
  const mine = recap.longest.length_seconds, { fact, next } = recap.compare;
  const bar = (name, time, seconds, color, delay) =>
    `<div class="bar"><div><span>${name}</span><span style="white-space: nowrap">${time}</span></div>` +
    `<i aria-hidden="true" style="width: ${Math.min(100, seconds / mine * 100).toFixed(1)}%; background: ${color}; animation-delay: ${delay}s"></i></div>`;
  return `<svg aria-hidden="true" width="344" height="96" viewBox="0 0 344 96" style="overflow: visible">${RECAP_ART["scene_" + fact[5]]}</svg>` +
    heading(fact[3], 32) +
    `<div class="paper bars">${bar("Your longest video", recapTime(mine), mine, "var(--maroon)", 0.3)}${bar(fact[2], fact[1], fact[0], "var(--navy)", 0.7)}` +
    (next ? bar(next[2], next[1], next[0], "var(--mustard)", 1.1) : "") + `<p class="note">${fact[4]}</p></div>`;
}

// ---------- SCREEN 5: what you watched, as slimes ----------
const SLIME_COLORS = [["#4d7c42", "#ffffff"], ["#e2702c", "#33241a"], ["#e8ae2e", "#33241a"], ["#9e3b40", "#ffffff"], ["#b9c48a", "#33241a"], ["#6b4a33", "#ffffff"]];
function slimeGenres() { return recap.genres.slice(0, 6); }
function slimeSizes() {
  // Tiny genres get a little extra room, so their name still fits
  const total = slimeGenres().reduce((sum, g) => sum + g.seconds, 0);
  const parts = slimeGenres().map(g => Math.max(0.065, g.seconds / total));
  const sum = parts.reduce((a, b) => a + b, 0);
  return parts.map(p => p / sum);
}
function slimeScreen() {
  const list = slimeGenres().map(g => g.genre + " " + Math.max(1, Math.round(g.seconds / 60))).join(", ");
  return heading("You were mostly into " + safe(genreInSentence(recap.top.genre)) + ".") +
    `<svg id="slimes" role="img" aria-label="Minutes watched: ${safe(list)}" width="344" height="340" viewBox="0 0 344 340" style="overflow: hidden"></svg>`;
}
async function startSlimes() {
  const frames = await slimeFrames;
  const box = document.getElementById("slimes");
  if (!box) return; // already on the next screen
  stopSlimes = playSlimes(box, slimeGenres().map(function (g, i) {
    return { name: genreShort(g.genre), color: SLIME_COLORS[i][0], ink: SLIME_COLORS[i][1] };
  }), frames);
}

// ---------- SCREEN 6: week by week ----------
function weeksScreen() {
  const most = Math.max(1, ...recap.weeks.flatMap(w => w.minutes));
  const cards = recap.weeks.map(function (w, i) {
    const color = SLIME_COLORS[Math.max(0, slimeGenres().findIndex(g => g.genre === w.genre))][0];
    const columns = w.minutes.map((m, k) =>
      `<div class="column"><b>${m}</b><i style="height: ${Math.max(2, m / most * 50).toFixed(0)}px; background: ${color}; animation-delay: ${(0.3 + i * 0.4 + k * 0.2).toFixed(1)}s"></i><span>wk ${recap.firstWeek + k + 1}</span></div>`).join("");
    return `<div class="paper weeks${i === 0 ? " jelly" : ""}"><h2>${safe(w.genre)}</h2><div class="columns">${columns}</div></div>`;
  }).join("");
  return heading(safe(recap.weeksHeadline), 30) + text("Minutes watched each week", 13) + cards;
}

// ---------- SHOWING THE SCREENS ----------
// back = background, front = text, done = the progress lines, then the button's two colors
function planScreens() {
  const plan = [
    { draw: calendarScreen, back: "#e8ae2e", front: "#33241a", done: "#33241a", button: "#33241a", buttonText: "#f6ead0", label: "See it", gap: 18 },
    { draw: growthScreen, back: "#9e3b40", front: "#f6ead0", done: "#e8ae2e", button: "#f6ead0", buttonText: "#9e3b40", gap: 20 }
  ];
  if (recap.longest) plan.push({ draw: longestScreen, back: "#3d6834", front: "#ffffff", done: "#e8ae2e", button: "#e8ae2e", buttonText: "#33241a", gap: 16, late: BURST + 0.95 });
  if (recap.compare) plan.push({ draw: compareScreen, back: "#26375a", front: "#f6ead0", done: "#e8ae2e", button: "#f6ead0", buttonText: "#26375a", gap: 14 });
  if (recap.top) plan.push({ draw: slimeScreen, after: startSlimes, back: "#f6ead0", front: "#33241a", done: "#9e3b40", button: "#9e3b40", buttonText: "#f6ead0", gap: 20 });
  if (recap.weeks.length) plan.push({ draw: weeksScreen, back: "#b9c48a", front: "#33241a", done: "#33241a", button: "#33241a", buttonText: "#f6ead0", gap: 10 });
  return plan;
}

function show(number) {
  stopSlimes();
  current = number;
  const screen = screens[number], last = number === screens.length - 1;
  const look = document.body.style;
  look.setProperty("--back", screen.back);
  look.setProperty("--front", screen.front);
  look.setProperty("--done", screen.done);
  look.setProperty("--button", screen.button);
  look.setProperty("--button-text", screen.buttonText);
  look.setProperty("--gap", screen.gap + "px");
  stage.innerHTML =
    `<div class="dots" aria-hidden="true">${screens.map((s, i) => `<span${i <= number ? "" : ' class="later"'}></span>`).join("")}</div>
     <p class="month">Your ${recap.name}</p>
     <div class="middle">${screen.draw()}</div>
     <button type="button"${screen.late ? ` class="pop" style="--at: ${screen.late}s"` : ""}>${last ? "Done" : screen.label || "Next"}</button>`;
  const button = stage.querySelector("button");
  button.addEventListener("click", last ? finish : () => show(number + 1));
  button.focus({ preventScroll: true, focusVisible: false });
  if (screen.after) screen.after();
}

// Opening the recap counts as seeing it, so the card on YouTube goes away even if you close the tab early.
// The button in the popup still opens it again.
async function markSeen() {
  if (preview || !recap.finished) return;
  const saved = await chrome.storage.local.get("recapSeen");
  if (!saved.recapSeen || saved.recapSeen < recap.month) await chrome.storage.local.set({ recapSeen: recap.month });
  chrome.runtime.sendMessage({ type: "checkRecap" }).catch(function () {}); // removes the dot on the icon
}

// "Great job!" fades in and out, then the tab closes by itself
function finish() {
  const bye = document.createElement("div");
  bye.className = "bye";
  bye.innerHTML = '<p role="status">Great job!<br>See you in a month!</p>';
  document.body.append(bye);
  setTimeout(async function () {
    const tab = await chrome.tabs.getCurrent();
    if (tab) chrome.tabs.remove(tab.id);
  }, 3900);
}

// The screens were drawn at 400 x 680. Make them bigger or smaller to fit the window.
function fit() {
  stage.style.zoom = Math.min(1.5, Math.max(0.6, Math.min((innerHeight - 24) / 680, innerWidth / 400)));
}

async function start() {
  fit();
  addEventListener("resize", fit);
  const saved = await chrome.storage.local.get(["state", "installedAt"]);
  const state = saved.state || { history: [], minimum: 0 };
  const now = new Date();
  const month = /^\d{4}-\d{2}$/.test(address.get("month") || "") ? address.get("month") : recapReadyMonth(saved, now) || recapMonthOf(now);
  recap = makeRecap(state.history, month, state.minimum, now);
  document.title = "Your " + recap.name;
  if (recap.videos === 0) {
    stage.innerHTML = `<p class="month">Your ${recap.name}</p><div class="middle">${heading("No videos here yet.")}${text("Each browser saves its own videos. Watch a few in this one, or open the recap in the browser you normally use.")}</div>`;
    return;
  }
  await document.fonts.ready;
  screens = planScreens();
  if (recap.top) slimeFrames = makeSlimes(slimeSizes());
  show(0);
  markSeen();
}
start();

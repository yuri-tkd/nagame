// SETTINGS PAGE - progress and developer data. Users are not meant to see this often.
// Open it by right-clicking the extension's icon and choosing Options.

const ROUND_SIZE = 10; // keep the same as VIDEOS_PER_ROUND in content.js
const DAY_STARTS_AT = 4; // keep the same as in content.js
let state = null;
let agreed = false; // did you click "Let's begin" on the welcome card?
let range = "day";

const byId = id => document.getElementById(id);

// Turns 732 into "12:12"
function formatTime(seconds) {
  seconds = Math.floor(seconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, "0");
  if (hours > 0) return hours + ":" + String(minutes).padStart(2, "0") + ":" + rest;
  return minutes + ":" + rest;
}

// The first moment of a period: today, last 7 days, last 30 days...
function periodStart(period) {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const days = { day: 0, week: 6, month: 29, year: 364 }[period];
  if (days === undefined) return 0; // "all"
  return midnight.getTime() - days * 24 * 60 * 60 * 1000;
}

function rowsIn(period) {
  const start = periodStart(period);
  return state.history.filter(r => Date.parse(r.first_watched || r.date) >= start);
}

// ---------- HOME PAGE ----------
// Did the minimum already go up today?
function raisedToday() {
  return state.lastRaiseDay === new Date(Date.now() - DAY_STARTS_AT * 60 * 60 * 1000).toDateString();
}

function showHome() {
  const on = state.on && agreed;
  byId("onSwitch").checked = on;
  if (!on) {
    byId("statusText").textContent = "Off";
    byId("roundText").textContent = "Nothing is hidden or counted.";
  } else {
    byId("statusText").textContent = state.minimum === 0
      ? "Learning your starting point"
      : "Hiding videos under " + formatTime(state.minimum);
    byId("roundText").textContent = state.minimum >= 600
      ? "You reached the final goal!"
      : state.round.length >= ROUND_SIZE
        ? (raisedToday() ? "Round done. Next step tomorrow." : "Round done. The next step comes after your next video.")
        : "This round: " + state.round.length + " / " + ROUND_SIZE + " videos";
  }
  const count = rowsIn(byId("periodSelect").value).length;
  byId("rowCountText").textContent = count + (count === 1 ? " video" : " videos") + " in this period";
  const last = state.history.map(r => r.last_watched || "").sort().pop();
  byId("lastSavedText").textContent = "Last recorded: " + (last ? localTime(last).slice(0, 16) : "nothing yet");
}

byId("onSwitch").addEventListener("change", function () {
  const on = byId("onSwitch").checked;
  // Read the newest copy first, so nothing YouTube just saved is lost
  chrome.storage.local.get(["state", "agreedAt"]).then(function (saved) {
    state = saved.state || state;
    // Not started yet: YouTube shows the welcome card, and "Let's begin" turns it on
    if (!saved.agreedAt) {
      showHome();
      chrome.tabs.create({ url: "https://www.youtube.com/" });
      return;
    }
    state.on = on;
    state.savedBy = "popup";
    chrome.storage.local.set({ state: state });
    showHome();
  });
});

byId("periodSelect").addEventListener("change", showHome);

// ---------- CHANNELS TO NEVER HIDE ----------
const pickerStyle = document.createElement("style");
pickerStyle.textContent = PICKER_STYLE;
document.head.appendChild(pickerStyle);
showPicker(byId("channelPicker"), function () {}); // see channels.js

// ---------- DEVELOPER DATA (CSV) ----------
// Puts text in quotes, so commas in titles don't break the file
function csvText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(Math.round(value));
  if (typeof value === "boolean") return String(value);
  return '"' + String(value).replace(/"/g, '""') + '"';
}

// Local time like 2026-12-22 10:12:49
function localTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const two = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " +
    two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds());
}

byId("downloadButton").addEventListener("click", function () {
  const columns = ["first_watched", "last_watched", "video_id", "title", "category", "genre", "type",
    "length_seconds", "watched_seconds", "background_seconds", "stopped_at_seconds", "progress", "status",
    "counted", "minimum_seconds", "channel"];
  const lines = [columns.join(",")];
  for (const r of rowsIn(byId("periodSelect").value)) {
    lines.push([
      csvText(localTime(r.first_watched)), csvText(localTime(r.last_watched)), csvText(r.id),
      csvText(r.title), csvText(r.category), csvText(r.genre), csvText(r.type), csvText(r.length_seconds),
      csvText(r.watched_seconds), csvText(r.background_seconds), csvText(r.stopped_at_seconds), csvText(r.progress),
      csvText(r.status), csvText(r.counted), csvText(r.minimum_seconds), csvText(r.channel)
    ].join(","));
  }
  // "\uFEFF" helps Excel read Japanese titles correctly
  const file = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "nagame_" + byId("periodSelect").value + "_" + localTime(new Date().toISOString()).slice(0, 10) + ".csv";
  link.click();
});

// ---------- PROGRESS PAGE ----------
function showProgress() {
  for (const tab of document.querySelectorAll(".tabs button")) {
    tab.classList.toggle("active", tab.dataset.range === range);
  }
  const rows = rowsIn(range).filter(r => r.length_seconds > 0);

  // Chart 1: time spent per genre (rows from version 0.2 have no category)
  const totals = {};
  for (const r of rows) {
    const genre = r.genre || r.category;
    if (!genre) continue;
    totals[genre] = (totals[genre] || 0) + (r.watched_seconds || 0);
  }
  drawBubbles(byId("bubbleChart"), Object.keys(totals).map(name => ({ name: name, seconds: totals[name] })));

  // Chart 2: today = each video in order; week/month = typical length per day
  let points = [];
  if (range === "day") {
    points = rows.map(r => ({
      label: localTime(r.first_watched).slice(11, 16),
      seconds: r.length_seconds,
      hover: (r.title || "Video") + "\n" + formatTime(r.length_seconds) + " · " + localTime(r.first_watched).slice(11, 16)
    }));
  } else {
    const days = range === "week" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const day = new Date();
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - i);
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      const lengths = rows
        .filter(r => Date.parse(r.first_watched) >= day.getTime() && Date.parse(r.first_watched) < next.getTime())
        .map(r => r.length_seconds)
        .sort((a, b) => a - b);
      if (lengths.length === 0) continue;
      // The middle value (median): one 2-hour video won't hide the pattern
      const middle = lengths[Math.floor(lengths.length / 2)];
      const label = (day.getMonth() + 1) + "/" + day.getDate();
      points.push({
        label: label,
        seconds: middle,
        hover: label + ": typical video " + formatTime(middle) + " (" + lengths.length + " videos)"
      });
    }
  }
  drawLengths(byId("lengthChart"), points, state.on ? state.minimum : 0);
}

byId("progressButton").addEventListener("click", function () {
  byId("homePage").hidden = true;
  byId("progressPage").hidden = false;
  showProgress();
});
byId("backButton").addEventListener("click", function () {
  byId("progressPage").hidden = true;
  byId("homePage").hidden = false;
  showHome();
});
for (const tab of document.querySelectorAll(".tabs button")) {
  tab.addEventListener("click", function () {
    range = tab.dataset.range;
    showProgress();
  });
}

// ---------- START ----------
// If YouTube saves something while the popup is open, show it
chrome.storage.onChanged.addListener(function (changes) {
  if (changes.agreedAt) agreed = Boolean(changes.agreedAt.newValue);
  if (!changes.state || !changes.state.newValue) return;
  state = changes.state.newValue;
  if (byId("progressPage").hidden) showHome(); else showProgress();
});

chrome.storage.local.get(["state", "agreedAt"]).then(function (saved) {
  agreed = Boolean(saved.agreedAt);
  state = saved.state || { on: false, minimum: 0, round: [], history: [] };
  showHome();
});

// ---------- INSTALL DATE AND WELCOME ----------
chrome.storage.local.get("installedAt").then(function (saved) {
  byId("installedText").textContent = "Started: " +
    (saved.installedAt ? localTime(saved.installedAt).slice(0, 10) : "not saved yet");
});

// The test buttons show only when the app was loaded from a folder ("Load unpacked")
chrome.management.getSelf().then(function (me) {
  byId("testButtons").hidden = me.installType !== "development";
});

// The recap with everything saved so far this month. It doesn't count as "seen".
byId("recapButton").addEventListener("click", function () {
  chrome.tabs.create({ url: "recap/recap.html?month=" + recapMonthOf(new Date()) + "&preview=1" });
});

// Shows the "Your month is ready" card once, on YouTube's home page
byId("cardButton").addEventListener("click", function () {
  chrome.storage.local.set({ recapTest: true });
  byId("welcomeText").textContent = "Go to YouTube's home page to see it.";
  byId("welcomeText").hidden = false;
});

byId("welcomeButton").addEventListener("click", function () {
  chrome.storage.local.remove("welcomed");
  byId("welcomeText").textContent = "Go to a YouTube tab to see it.";
  byId("welcomeText").hidden = false;
});

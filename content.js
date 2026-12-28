// NAGAME - version 1.3
// Runs quietly on YouTube. Apart from the first-time welcome (welcome.js)
// and the monthly recap card (recap/card.js), nothing shows on the page. Click the extension's icon to turn it on or off.

// ---------- 1. SETTINGS (try changing these!) ----------
const VIDEOS_PER_ROUND = 10;     // how many videos before the minimum goes up
const GROWTH = 1.10;             // 1.10 = the minimum goes up 10% each time
const MAX_START = 60;            // the first round never starts above 60 seconds, even if you only watch long videos
const MAX_MINIMUM = 600;         // stop growing at 600 seconds (10 minutes)
const SHORTS_FADE = [            // Shorts disappear little by little as the minimum (in seconds) grows
  { minimum: 30, hide: 0.25 },   // 1 in 4
  { minimum: 45, hide: 0.5 },    // half
  { minimum: 60, hide: 0.75 },   // 3 in 4
  { minimum: 90, hide: 1 }       // all of them, and the Shorts button
];
const COUNT_AFTER_PART = 0.7;    // a video counts after you watch 70% of it...
const COUNT_AFTER_SECONDS = 600; // ...or 10 minutes of it, whichever comes first
const COMPLETE_AT = 0.9;         // "complete" = you reached 90% of the video...
const COMPLETE_WATCHED = 0.7;    // ...and really watched 70% of it (so skipping to the end is not enough)
const MAX_CHANNELS = 5;          // how many channels can be never hidden
const SAVE_AFTER_SECONDS = 5;    // videos you leave within 5 seconds are not saved
const DAY_STARTS_AT = 4;         // a new day starts at 4 AM, so one late night is one day (same number in options.js)
const ONE_RAISE_PER_DAY = true;  // false = the minimum can go up many times a day

// ---------- 2. WHAT THE APP REMEMBERS (saved in your browser) ----------
let state = {
  version: 5,
  on: false,          // is the app activated?
  minimum: 0,         // videos shorter than this (in seconds) are hidden
  round: [],          // videos counted in this round
  history: [],        // one row for every video you watched
  lastRaiseDay: ""    // the last day the minimum went up
};

// Nothing is saved or hidden until you click "Let's begin" on the welcome card,
// even if the app was turned on some other way.
let agreed = false;
// Channel names are saved only if you agreed to the policy that mentions them
let savesChannels = false;
// The number of hidden videos is counted only if you agreed in version 1.3 or later, or pressed "Start counting"
let countsCleared = false;
function isActive() {
  return state.on && agreed;
}

// Each open YouTube tab gets its own name, so tabs don't undo each other.
const TAB_NAME = Math.random().toString(36).slice(2);

// After you reload the extension, YouTube tabs that were already open still
// run the old copy of this file. The old copy can't save, so it stops itself.
let timer = null;
function isDisconnected() {
  if (chrome.runtime && chrome.runtime.id) return false;
  clearInterval(timer);
  return true;
}

function save() {
  if (isDisconnected()) return;
  state.savedBy = TAB_NAME;
  chrome.storage.local.set({ state: state });
}

// Turns 732 into "12:12" and 3725 into "1:02:05"
function formatTime(seconds) {
  seconds = Math.floor(seconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, "0");
  if (hours > 0) return hours + ":" + String(minutes).padStart(2, "0") + ":" + rest;
  return minutes + ":" + rest;
}

// ---------- 3. HIDE SHORT VIDEOS ----------
// Turns "3:30" into 210 and "1:02:05" into 3725. Some languages write 3.30 instead of 3:30.
function readTime(text) {
  let seconds = 0;
  for (const part of text.split(/[:.]/)) seconds = seconds * 60 + Number(part);
  return seconds;
}

// Finds the little time label on a video's picture
function getCardLength(card) {
  for (const label of card.querySelectorAll('[class*="badge" i], [class*="time-status" i]')) {
    const text = label.textContent.trim();
    if (/^(\d+[:.])?\d{1,2}[:.]\d{2}$/.test(text)) return readTime(text);
  }
  return null; // no label (live streams, playlists, ads), so we leave it alone
}

// Channels you picked are never hidden (see channels.js)
let allowedChannels = [];
function readChannels(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_CHANNELS).map(channel => ({
    name: channel.name.trim().toLowerCase(),
    handle: (channel.handle || "").toLowerCase()
  }));
}

// The home page links to the channel. The list next to a video only shows its name.
function isAllowedChannel(card) {
  if (allowedChannels.length === 0) return false;
  for (const part of card.querySelectorAll("*")) {
    const text = part.textContent.trim().toLowerCase();
    if (allowedChannels.some(channel => channel.name === text)) return true;
    const address = part.getAttribute("href") || "";
    if (!address.startsWith("/@")) continue;
    const handle = decodeURIComponent(address.split(/[/?]/)[1]).toLowerCase();
    if (allowedChannels.some(channel => channel.handle === handle)) return true;
  }
  return false;
}

// How many Shorts should be hidden right now? 0 = none, 0.5 = half, 1 = all
function getShortsHidden() {
  let part = 0;
  for (const step of SHORTS_FADE) {
    if (state.minimum >= step.minimum) part = step.hide;
  }
  return part;
}

// Gives each Short its own fixed number from 0 to 0.999, made from its ID.
// The same Short always gets the same number, so it never flickers in and out.
function getShortNumber(id) {
  let number = 0;
  for (const letter of id) number = (number * 31 + letter.charCodeAt(0)) % 1000003;
  return (number % 1000) / 1000;
}

function isShortHidden(link, part) {
  const id = link.getAttribute("href").split("/")[2].split("?")[0];
  return getShortNumber(id) < part;
}

function hideShortVideos() {
  document.documentElement.classList.toggle("focus-steps-no-scroll", isScrollStopped());

  // Only the home page and the list next to a video. Search results stay untouched.
  const recommendationPage = location.pathname === "/" || location.pathname === "/watch";
  const active = isActive() && recommendationPage;
  const shortsHidden = active ? getShortsHidden() : 0;

  for (const card of document.querySelectorAll("ytd-rich-item-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-reel-item-renderer, ytm-shorts-lockup-view-model-v2")) {
    const length = getCardLength(card);
    const shortLink = card.querySelector('a[href^="/shorts/"]');
    const hide = ((active && length !== null && length < state.minimum) ||
      (shortLink !== null && isShortHidden(shortLink, shortsHidden))) && !isAllowedChannel(card);
    card.classList.toggle("focus-steps-hidden", hide);
    if (hide) countCleared(card, shortLink);
  }

  // A row of Shorts disappears when every Short in it is hidden, so no empty row is left
  for (const row of document.querySelectorAll("ytd-rich-section-renderer, ytd-reel-shelf-renderer")) {
    const links = [...row.querySelectorAll('a[href^="/shorts/"]')];
    const allHidden = links.length > 0 && links.every(link => isShortHidden(link, shortsHidden));
    row.classList.toggle("focus-steps-hidden", allHidden);
  }

  // The Shorts button in the menu goes last. Its name changes with the language (ショート in Japanese),
  // so we also look for its place: right after Home, and the only one there without an address.
  for (const link of document.querySelectorAll('ytd-guide-entry-renderer a[title="Shorts"], ytd-guide-entry-renderer:has(a[href="/"]) + ytd-guide-entry-renderer a[title]:not([href]), ytd-mini-guide-entry-renderer a[href^="/shorts"]')) {
    link.classList.toggle("focus-steps-hidden", shortsHidden === 1);
  }
}

// Counts each hidden video once a day in this tab. Only the number is saved, never which videos.
let clearedDay = getDayName();
let clearedIds = new Set();
let clearedWaiting = 0;
let clearedSending = false;
function getDayName() {
  const now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

function countCleared(card, shortLink) {
  if (!countsCleared) return;
  const link = shortLink || card.querySelector('a[href*="/watch?v="]');
  if (!link) return;
  const address = new URL(link.getAttribute("href"), location.origin);
  const id = shortLink ? address.pathname.split("/")[2] : address.searchParams.get("v");
  if (!id || clearedIds.has(id)) return;
  clearedIds.add(id);
  clearedWaiting = clearedWaiting + 1;
}

// background.js adds the numbers up, so two YouTube tabs can't overwrite each other
function saveCleared() {
  const today = getDayName();
  if (clearedWaiting > 0 && !clearedSending) {
    const count = clearedWaiting;
    clearedSending = true;
    chrome.runtime.sendMessage({ type: "cleared", day: clearedDay, count: count })
      .then(function (answer) { if (answer === "saved") clearedWaiting = clearedWaiting - count; })
      .catch(function () {}) // try again next second
      .finally(function () { clearedSending = false; });
  } else if (clearedWaiting === 0 && clearedDay !== today) {
    clearedDay = today;
    clearedIds = new Set();
  }
}

// ---------- 3b. NO ENDLESS SCROLLING ----------
// Once Shorts are fully hidden (1:30), a Short you open still plays, but you can't move on to the next one.
function isScrollStopped() {
  return Boolean(chrome.runtime && chrome.runtime.id) && isActive() &&
    location.pathname.startsWith("/shorts/") && getShortsHidden() === 1;
}

// Comments, the description and pop-up menus still scroll, and typing still works
function isInPanel(target) {
  return Boolean(target.closest && target.closest("ytd-engagement-panel-section-list-renderer, ytd-comments, ytd-popup-container, tp-yt-paper-dialog, ytd-guide-renderer, #focus-steps-welcome, input, textarea, [contenteditable]"));
}

function stopScroll(event) {
  if (!isScrollStopped() || event.ctrlKey || event.metaKey) return; // Ctrl + scroll zooms the page
  if (event.type === "keydown" && !["ArrowUp", "ArrowDown", "PageUp", "PageDown"].includes(event.key)) return;
  if (isInPanel(event.target)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

for (const type of ["wheel", "touchmove", "keydown"]) {
  window.addEventListener(type, stopScroll, { capture: true, passive: false });
}

// ---------- 4. FIND OUT ABOUT A VIDEO (title, length, genre) ----------
// We quietly read the video's own YouTube page in the background.
const videoInfo = {}; // video id -> what we found

// Finds "name":"value" in the page and returns the value
function findText(text, name) {
  const match = text.match(new RegExp('"' + name + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"'));
  return match ? JSON.parse('"' + match[1] + '"') : null;
}

// Finds "name":["a","b"] in the page and returns the list
function findList(text, name) {
  const match = text.match(new RegExp('"' + name + '"\\s*:\\s*(\\[(?:"(?:[^"\\\\]|\\\\.)*"\\s*,?\\s*)*\\])'));
  return match ? JSON.parse(match[1]) : [];
}

function loadVideoInfo(id) {
  if (videoInfo[id]) return videoInfo[id];
  videoInfo[id] = { loading: true };
  fetch("/watch?v=" + id)
    .then(response => response.text())
    .then(function (page) {
      const detailsStart = page.search(/"videoDetails"\s*:/);
      const details = detailsStart >= 0 ? page.slice(detailsStart, detailsStart + 30000) : "";
      const categoryStart = page.indexOf('"playerMicroformatRenderer"');
      const categoryPart = categoryStart >= 0 ? page.slice(categoryStart) : "";
      const title = findText(details, "title");
      const category = findText(categoryPart, "category") || "Other";
      videoInfo[id] = {
        title: title,
        channel: findText(details, "author") || "",
        length: Number(findText(details, "lengthSeconds")) || 0,
        category: category,
        genre: guessGenre({ // see genre.js
          title: title,
          tags: findList(details, "keywords"),
          description: findText(details, "shortDescription"),
          category: category
        }),
        isShort: /"isShortsEligible"\s*:\s*true/.test(categoryPart),
        live: /"isLive"\s*:\s*true/.test(details)
      };
    })
    .catch(function () {
      videoInfo[id] = { failed: true, category: "Other", genre: "Other" };
    });
  return videoInfo[id];
}

// ---------- 5. WHICH VIDEO IS PLAYING? ----------
function getVideoId() {
  if (location.pathname === "/watch") return new URLSearchParams(location.search).get("v");
  if (location.pathname.startsWith("/shorts/")) return location.pathname.split("/")[2];
  return null;
}

// Ads and small previews are videos too. The real one has the right length.
function findPlayingVideo(info) {
  if (document.querySelector(".ad-showing, .ad-interrupting")) return null;
  const videos = [...document.querySelectorAll("video.html5-main-video"), ...document.querySelectorAll("video")];
  for (const video of videos) {
    if (video.paused || !(video.duration > 0) || video.duration === Infinity) continue;
    if (!info.length || Math.abs(video.duration - info.length) <= 2) return video;
  }
  return null;
}

// ---------- 6. TRACK WHAT YOU WATCH ----------
let current = null; // the video open right now
let ticks = 0;
let lastCheck = Date.now(); // when we last looked at the video
let lastPosition = null;    // where the video was at that moment (null = not playing)

// How many seconds of video played since the last check?
// (Browsers slow down hidden tabs, so we can't just add 1 each time.)
function getStep(video) {
  const now = Date.now();
  const mostPossible = ((now - lastCheck) / 1000) * video.playbackRate + 1;
  const moved = lastPosition === null ? -1 : video.currentTime - lastPosition;
  lastCheck = now;
  lastPosition = video.currentTime;
  if (moved >= 0 && moved <= mostPossible) return moved;
  return video.playbackRate; // just started, or skipped to another part
}

// Finds this video's row. If you come back to a video you didn't finish,
// we keep adding to the same row instead of starting a new one.
function findRecord() {
  if (current.key) return state.history.find(r => r.key === current.key) || null;
  for (let i = state.history.length - 1; i >= 0; i--) {
    const record = state.history[i];
    if (record.id === current.id) {
      if (record.status === "partial") {
        current.key = record.key;
        return record;
      }
      return null; // you finished it before, so this is a new watch
    }
  }
  return null;
}

function isComplete(record) {
  return record.furthest_seconds >= record.length_seconds * COMPLETE_AT &&
    record.watched_seconds >= record.length_seconds * COMPLETE_WATCHED;
}

function checkWatching() {
  const id = getVideoId();
  if (!current || current.id !== id) {
    const type = location.pathname.startsWith("/shorts/") ? "short" : "video";
    current = id ? { id: id, type: type, key: null, waiting: 0, background: 0 } : null;
    lastPosition = null;
  }
  if (!isActive() || !current) return;

  const info = loadVideoInfo(current.id);
  if (info.loading || info.live) return;
  const video = findPlayingVideo(info);
  if (!video) {
    lastPosition = null;
    return;
  }

  const length = info.length || Math.round(video.duration);
  const step = getStep(video); // PiP and background playing count too
  // Also note how much played while the tab was hidden (PiP, another tab or app)
  const backgroundStep = document.hidden ? step : 0;
  const now = new Date().toISOString();

  let record = findRecord();
  if (!record) {
    current.waiting = current.waiting + step;
    current.background = current.background + backgroundStep;
    if (current.waiting < SAVE_AFTER_SECONDS) return;
    record = {
      key: current.id + "-" + Date.now(),
      id: current.id,
      title: info.title || document.title.replace(/ - YouTube$/, ""),
      category: info.category,
      genre: info.genre,
      type: info.isShort ? "short" : current.type, // some extensions open Shorts as normal videos
      length_seconds: length,
      watched_seconds: current.waiting,
      background_seconds: current.background,
      stopped_at_seconds: 0,
      furthest_seconds: 0,
      progress: "",
      status: "partial",
      counted: false,
      minimum_seconds: state.minimum,
      channel: savesChannels ? info.channel || "" : "",
      first_watched: now,
      last_watched: now
    };
    state.history.push(record);
    current.key = record.key;
  } else {
    record.watched_seconds = record.watched_seconds + step;
    // Older rows never measured this, so they stay blank (blank = unknown, not 0)
    if (typeof record.background_seconds === "number") {
      record.background_seconds = record.background_seconds + backgroundStep;
    }
  }

  // Where you are in the video right now
  const position = Math.floor(video.currentTime);
  record.stopped_at_seconds = position;
  record.furthest_seconds = Math.max(record.furthest_seconds, position);
  record.progress = formatTime(position) + "/" + formatTime(length);
  record.last_watched = now;
  if (isComplete(record)) record.status = "complete";

  // Does it count toward the round yet? (Skipping ahead doesn't count.)
  const needed = Math.min(length * COUNT_AFTER_PART, COUNT_AFTER_SECONDS);
  // The same video counts only once per round. Watching it again is still recorded.
  const alreadyInRound = state.round.some(v => v.id === record.id);
  if (!record.counted && !alreadyInRound && record.watched_seconds >= needed) {
    record.counted = true;
    countVideo(record);
    save();
    return;
  }

  // Save every 5 seconds, so closing the tab loses almost nothing
  ticks = ticks + 1;
  if (ticks % 5 === 0) save();
}

// Videos saved before version 0.7 have no genre. Look them up, one at a time.
function fillMissingGenre() {
  if (!isActive() || document.hidden) return;
  const record = state.history.find(r => r.id && !r.genre);
  if (!record) return;
  const info = loadVideoInfo(record.id);
  if (info.loading) return;
  if (info.failed) {
    record.genre = YOUTUBE_CATEGORIES[record.category] || record.category || "Other";
  } else {
    record.genre = info.genre;
    if (info.isShort) record.type = "short";
  }
  save();
}

// ---------- 7. YOUR RULE: 10 VIDEOS, THEN 10% LONGER ----------
// Adds 10% and rounds up to a whole second: 21 -> 23.1 -> 24
function addGrowth(seconds) {
  const longer = Math.round(seconds * GROWTH * 1000) / 1000; // avoids 11.000000000000002
  return Math.min(Math.ceil(longer), MAX_MINIMUM);
}

function countVideo(record) {
  state.round.push({ id: record.id, length: record.length_seconds });

  const today = new Date(Date.now() - DAY_STARTS_AT * 60 * 60 * 1000).toDateString();
  const allowedToday = !ONE_RAISE_PER_DAY || state.lastRaiseDay !== today;

  if (state.round.length >= VIDEOS_PER_ROUND && allowedToday) {
    if (state.minimum === 0) {
      // The very first round: the shortest video you watched sets your starting point (1 minute at most)
      const lastTen = state.round.slice(-VIDEOS_PER_ROUND);
      state.minimum = Math.min(addGrowth(Math.min(...lastTen.map(v => v.length))), MAX_START);
    } else {
      // After that, the minimum itself goes up, whatever you watched
      state.minimum = addGrowth(state.minimum);
    }
    state.round = [];
    state.lastRaiseDay = today;
  }
}

// ---------- 8. UPGRADE OLDER DATA ----------
function upgrade(saved) {
  if (saved.version >= 5) return saved;
  const next = saved.version >= 3 ? Object.assign({}, saved) : upgradeFrom02(saved);
  // Version 0.9.3 changed what "complete" means, so older videos follow the new rule too.
  // Videos from version 0.2 have no watch time, so they stay blank.
  next.history = (next.history || []).map(function (record) {
    if (typeof record.watched_seconds !== "number" || typeof record.furthest_seconds !== "number") return record;
    return Object.assign({}, record, { status: isComplete(record) ? "complete" : "partial" });
  });
  // Version 1.3 knows more genre words, so videos left in "Other" are sorted again by their title
  next.history = next.history.map(function (record) {
    if (record.genre !== "Other" || !record.title) return record;
    return Object.assign({}, record, { genre: guessGenre({ title: record.title, category: record.category }) });
  });
  next.version = 5;
  return next;
}

function upgradeFrom02(saved) {
  const history = [];
  let removedLength = null;
  for (const old of saved.history || []) {
    const before = history[history.length - 1];
    // Version 0.2 sometimes saved the same video twice, one second apart
    if (before && before.length_seconds === old.length_seconds &&
        Date.parse(old.date) - Date.parse(before.first_watched) < 5000) {
      removedLength = old.length_seconds;
      continue;
    }
    history.push({
      key: "old-" + old.date, id: "", title: "", category: "", type: old.type,
      length_seconds: old.length_seconds, watched_seconds: null,
      stopped_at_seconds: null, furthest_seconds: null, progress: "", status: "",
      counted: true, minimum_seconds: old.minimum_seconds,
      first_watched: old.date, last_watched: old.date
    });
  }
  const round = saved.round || [];
  if (removedLength !== null && round.length > 0 && round[0].length === removedLength) round.shift();
  return Object.assign({}, saved, { version: 3, history: history, round: round });
}

// ---------- 9. START ----------
// connect.js says hello to check that this tab is still connected
chrome.runtime.onMessage.addListener(function (message, sender, answer) {
  if (message.type === "hello") answer("connected");
});

// When the popup or another tab changes something, use the newest copy.
chrome.storage.onChanged.addListener(function (changes) {
  if (changes.agreedAt) {
    agreed = Boolean(changes.agreedAt.newValue);
    hideShortVideos();
  }
  if (changes.countsCleared) countsCleared = Boolean(changes.countsCleared.newValue);
  if (changes.savesChannels) savesChannels = Boolean(changes.savesChannels.newValue);
  if (changes.allowedChannels) {
    allowedChannels = readChannels(changes.allowedChannels.newValue);
    hideShortVideos();
  }
  const next = changes.state && changes.state.newValue;
  if (next && next.savedBy !== TAB_NAME) {
    // Two tabs can play at once: keep this tab's own video row
    const mine = current && current.key ? state.history.find(r => r.key === current.key) : null;
    state = next;
    if (mine) {
      const place = state.history.findIndex(r => r.key === mine.key);
      if (place >= 0 && state.history[place].watched_seconds < mine.watched_seconds) state.history[place] = mine;
      if (place < 0) state.history.push(mine);
    }
    hideShortVideos();
  }
});

// Save right away when you switch tabs or close YouTube
document.addEventListener("visibilitychange", function () {
  if (document.hidden && isActive()) save();
});
window.addEventListener("pagehide", function () {
  if (isActive()) save();
});

chrome.storage.local.get(["state", "agreedAt", "allowedChannels", "savesChannels", "countsCleared"]).then(function (saved) {
  countsCleared = Boolean(saved.countsCleared);
  savesChannels = Boolean(saved.savesChannels);
  allowedChannels = readChannels(saved.allowedChannels);
  agreed = Boolean(saved.agreedAt);
  if (saved.state) {
    const upgraded = upgrade(saved.state);
    if (upgraded !== saved.state) {
      state = upgraded;
      save();
    } else {
      state = saved.state;
    }
  }
  hideShortVideos();
  timer = setInterval(function () {
    if (isDisconnected()) return;
    checkWatching();
    fillMissingGenre();
    saveCleared();
    hideShortVideos();
  }, 1000);
});

// DEEPER DATA - turns your saved videos into one row per day, for the "Go deeper" cards and daily graphs.
// Nothing here touches the page or the internet. Day 1 is the day you started.
// A video belongs to the day you first opened it, the same as in the recap.

const DEEPER_TIMES = ["Morning", "Afternoon", "Evening", "Late night"];

// 5 to 11, 12 to 16, 17 to 21, and 22 to 4
function deeperTime(hour) {
  if (hour >= 5 && hour < 12) return 0;
  if (hour >= 12 && hour < 17) return 1;
  if (hour >= 17 && hour < 22) return 2;
  return 3;
}

// A date -> "2026-12-28" (the name of a day in the cleared list, see content.js)
function deeperDayName(date) {
  return recapMonthOf(date) + "-" + String(date.getDate()).padStart(2, "0");
}

function deeperMidnight(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

// How many days after "from" is "to"? (Rounded, because the clocks change twice a year)
function deeperDaysBetween(from, to) {
  return Math.round((deeperMidnight(to) - deeperMidnight(from)) / (24 * 60 * 60 * 1000));
}

function emptyDay(first, last) {
  return {
    first: first, last: last,        // day numbers: the same for one day, different for a week
    minimum: null, longest: null,    // seconds (null = nothing to show)
    cleared: null,                   // short videos hidden (null = not counted yet)
    parts: 0, started: 0, finished: 0,
    times: [0, 0, 0, 0], genres: {}, // seconds
    longSeconds: 0, seconds: 0
  };
}

// history = your saved videos, cleared = { "2026-12-28": 14 }, startedAt = the day you installed Nagame,
// lastDay = the last day to show, currentMinimum = only when lastDay is today
function makeDays(history, cleared, startedAt, lastDay, currentMinimum) {
  const rows = (history || []).filter(r => r.first_watched && new Date(r.first_watched) < new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1));
  const starts = rows.map(r => Date.parse(r.first_watched));
  if (Date.parse(startedAt)) starts.push(Date.parse(startedAt));
  if (starts.length === 0) return [];
  const dayOne = new Date(starts.reduce((a, b) => Math.min(a, b)));

  const days = [];
  for (let n = 1; n <= deeperDaysBetween(dayOne, lastDay) + 1; n++) {
    const day = emptyDay(n, n);
    day.date = new Date(dayOne.getFullYear(), dayOne.getMonth(), dayOne.getDate() + n - 1);
    const count = (cleared || {})[deeperDayName(day.date)];
    if (typeof count === "number") day.cleared = count;
    days.push(day);
  }

  for (const r of rows) {
    const date = new Date(r.first_watched);
    const day = days[deeperDaysBetween(dayOne, date)];
    if (r.minimum_seconds > 0) day.minimum = Math.max(day.minimum || 0, r.minimum_seconds);
    if (!(r.watched_seconds > 0) || !(r.length_seconds > 0)) continue; // the oldest rows have no watch time
    day.started++;
    day.parts += Math.min(1, r.watched_seconds / r.length_seconds); // replays don't count twice
    if (r.status === "complete") {
      day.finished++;
      day.longest = Math.max(day.longest || 0, r.length_seconds);
    }
    const genre = r.genre || "Other";
    day.genres[genre] = (day.genres[genre] || 0) + r.watched_seconds;
    day.times[deeperTime(date.getHours())] += r.watched_seconds;
    day.seconds += r.watched_seconds;
    if (r.type !== "short") day.longSeconds += r.watched_seconds;
  }

  if (currentMinimum > 0 && days.length) days[days.length - 1].minimum = currentMinimum;
  // The minimum stays the same on days you don't watch
  for (let i = 1; i < days.length; i++) if (days[i].minimum === null) days[i].minimum = days[i - 1].minimum;
  return days;
}

// Your 4 biggest genres. Everything else becomes "Other".
function topGenres(groups) {
  const totals = {};
  for (const g of groups) for (const genre in g.genres) totals[genre] = (totals[genre] || 0) + g.genres[genre];
  return Object.keys(totals).filter(g => g !== "Other").sort((a, b) => totals[b] - totals[a]).slice(0, 4);
}

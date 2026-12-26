// WHEN - decides if a monthly recap is ready. Used by YouTube, the popup and the background.
// A recap covers one calendar month and is ready on the 1st of the next month.

const RECAP_DAYS_NEEDED = 7;    // skip a month if you used the app for less than a week of it
const RECAP_VIDEOS_NEEDED = 5;  // ...or watched fewer videos than this

const RECAP_MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

// A date -> "2026-12"
function recapMonthOf(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

// "2026-12" -> first moment of that month, and first moment of the next one
function recapMonthStart(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1);
}
function recapMonthEnd(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number, 1);
}
function recapMonthName(month) {
  return RECAP_MONTHS[Number(month.split("-")[1]) - 1];
}

function recapRows(history, month) {
  const start = recapMonthStart(month).getTime();
  const end = recapMonthEnd(month).getTime();
  return (history || []).filter(function (row) {
    const time = Date.parse(row.first_watched || row.date);
    return time >= start && time < end;
  });
}

// Returns "2026-12" if last month's recap is ready, or null.
// saved = what's in chrome.storage: { state, installedAt }
function recapReadyMonth(saved, now) {
  const lastMonth = recapMonthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const rows = recapRows(saved.state && saved.state.history, lastMonth).filter(r => r.watched_seconds > 0);
  if (rows.length < RECAP_VIDEOS_NEEDED) return null;
  const started = Math.max(recapMonthStart(lastMonth).getTime(), Date.parse(saved.installedAt) || 0);
  const days = (recapMonthEnd(lastMonth).getTime() - started) / (24 * 60 * 60 * 1000);
  return days >= RECAP_DAYS_NEEDED ? lastMonth : null;
}

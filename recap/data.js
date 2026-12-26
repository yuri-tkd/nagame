// DATA - turns your saved videos into the numbers on each recap screen.
// Nothing here touches the page, so you can read it like a small analysis:
// filter the month, group by genre, sum the minutes, compare the weeks.

// How a genre is named on a slime (short) and in a sentence
const RECAP_GENRES = {
  "Gaming": ["Gaming", "gaming"],
  "Music": ["Music", "music"],
  "Movies & TV": ["Movies", "movies and TV"],
  "Anime & VTubers": ["Anime", "anime and VTubers"],
  "Sports": ["Sports", "sports"],
  "Fitness & Health": ["Fitness", "fitness"],
  "News & Politics": ["News", "the news"],
  "Learning": ["Learning", "learning"],
  "Nature & Animals": ["Nature", "animals"],
  "Tech": ["Tech", "tech"],
  "Cars": ["Cars", "cars"],
  "Food": ["Food", "food"],
  "Travel & Vlogs": ["Travel", "travel and vlogs"],
  "Comedy": ["Comedy", "comedy"],
  "Entertainment": ["Shows", "entertainment"],
  "Self-improvement": ["Growth", "self-improvement"],
  "Other": ["Other", "a bit of everything"]
};
function genreShort(genre) { return (RECAP_GENRES[genre] || [genre])[0]; }
function genreInSentence(genre) { return (RECAP_GENRES[genre] || [genre, genre.toLowerCase()])[1]; }

// Real-life things to compare with your longest video.
// [seconds, time to show, what it is, headline, small print, drawing]
// The running records can be broken, so check them before each release.
const RECAP_FACTS = [
  [12, "0:12", "Wright brothers' first flight", "You outlasted the first airplane flight.", "Kitty Hawk, December 17, 1903.", "plane"],
  [59, "0:59", "Wright brothers' best flight that day", "You stayed up longer than the Wright brothers.", "Their fourth flight, December 17, 1903.", "plane"],
  [162, "2:42", "Apollo 11 drops its first stage", "You outlasted a Moon rocket's first stage.", "Saturn V, July 16, 1969.", "rocket"],
  [206, "3:26", "1500 m world record", "The 1500 m champion finished. You kept going.", "Hicham El Guerrouj, 1998.", "watch"],
  [420, "7:00", "Crew cleaning a whole Shinkansen", "They cleaned a bullet train. You were still watching.", "Turnaround cleaning in Japan.", "train"],
  [449, "7:29", "Longest total solar eclipse", "You outlasted the longest eclipse.", "Due in 2186, the longest in 12,000 years.", "eclipse"],
  [500, "about 8:20", "Sunlight reaching Earth", "Sunlight got here before you finished.", "Average time from the Sun to Earth.", "sun"],
  [709, "11:49", "Apollo 11, launch to orbit", "Apollo 11 reached orbit. You were still watching.", "July 16, 1969.", "rocket"],
  [755, "12:35", "5000 m world record", "You outlasted the fastest 5K ever run on a track.", "Joshua Cheptegei, 2020.", "watch"],
  [922, "15:22", "First American spaceflight", "You outlasted a trip to space.", "Alan Shepard, Freedom 7, 1961.", "rocket"],
  [1571, "26:11", "10,000 m world record", "The fastest 10K on a track ended before your video did.", "Joshua Cheptegei, 2020.", "watch"],
  [1932, "about 32 min", "Longest emperor penguin dive", "You outlasted a diving penguin.", "32.2 minutes, recorded in Antarctica (study published 2018).", "penguin"]
];

// 872 -> "14:32"
function recapTime(seconds) {
  seconds = Math.round(seconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, "0");
  return hours > 0 ? hours + ":" + String(minutes).padStart(2, "0") + ":" + rest : minutes + ":" + rest;
}

// 130 -> "2 minutes 10", 20 -> "20 seconds"
function recapTimeInWords(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return rest + (rest === 1 ? " second" : " seconds");
  const words = minutes + (minutes === 1 ? " minute" : " minutes");
  return rest === 0 ? words : words + " " + rest;
}

// The month as 4 almost equal weeks, so the last one isn't longer or shorter by much
function recapWeek(day, daysInMonth) {
  return Math.min(3, Math.floor((day - 1) / (daysInMonth / 4)));
}

function makeRecap(history, month, currentMinimum, now) {
  const start = recapMonthStart(month);
  const end = recapMonthEnd(month);
  const daysInMonth = Math.round((end - start) / (24 * 60 * 60 * 1000));
  const finished = now >= end; // false = preview of a month that is still going
  const all = recapRows(history, month).sort((a, b) => Date.parse(a.first_watched) - Date.parse(b.first_watched));
  const rows = all.filter(r => r.watched_seconds > 0);

  // Screen 1: which days did you watch?
  const days = new Set(all.map(r => new Date(r.first_watched).getDate()));

  // Screen 2: how the minimum grew (it only goes up)
  const seen = all.map(r => r.minimum_seconds).filter(m => m > 0);
  if (!finished && currentMinimum > 0) seen.push(currentMinimum);
  const levels = [...new Set(seen)].sort((a, b) => a - b);
  const count = Math.min(4, levels.length);
  const steps = [];
  for (let i = 0; i < count; i++) {
    steps.push(levels[count === 1 ? 0 : Math.round(i * (levels.length - 1) / (count - 1))]);
  }

  // Screen 3 and 4: the longest video you finished
  const longestOf = list => list.reduce((best, r) => !best || r.length_seconds > best.length_seconds ? r : best, null);
  const longest = longestOf(rows.filter(r => r.status === "complete"));
  let compare = null;
  if (longest) {
    const beaten = RECAP_FACTS.filter(f => f[0] < longest.length_seconds).reverse();
    if (beaten.length > 0) compare = { fact: beaten[0], next: beaten[1] || null };
  }

  // Screen 5: minutes per genre, most first
  const totals = {};
  for (const r of rows) {
    const genre = r.genre || "Other";
    if (!totals[genre]) totals[genre] = { genre: genre, seconds: 0, weeks: [0, 0, 0, 0] };
    totals[genre].seconds += r.watched_seconds;
    totals[genre].weeks[recapWeek(new Date(r.first_watched).getDate(), daysInMonth)] += r.watched_seconds;
  }
  const genres = Object.values(totals).sort((a, b) => b.seconds - a.seconds).filter(g => g.seconds >= 30);
  const top = genres.find(g => g.genre !== "Other") || genres[0] || null;

  // Screen 6: the top 3 genres, week by week (only weeks since you started)
  const active = [0, 1, 2, 3].filter(w => genres.some(g => g.weeks[w] > 0));
  const firstWeek = active.length ? active[0] : 0;
  const lastWeek = finished ? 3 : (active.length ? active[active.length - 1] : 0);
  const named = genres.filter(g => g.genre !== "Other");
  const three = (named.length >= 3 ? named : genres).slice(0, 3).map(function (g) {
    const minutes = g.weeks.slice(firstWeek, lastWeek + 1).map(s => Math.round(s / 60));
    return { genre: g.genre, minutes: minutes, change: minutes[minutes.length - 1] - minutes[0] };
  });

  return {
    month: month, name: recapMonthName(month), finished: finished, videos: rows.length,
    firstWeekday: start.getDay(), daysInMonth: daysInMonth, days: days,
    steps: steps, longest: longest, compare: compare, genres: genres, top: top,
    weeks: three, firstWeek: firstWeek, weeksHeadline: weeksHeadline(three, finished)
  };
}

// "Nature grew. Comedy shrank." Only for finished months: a half week would always look smaller.
function weeksHeadline(weeks, finished) {
  if (weeks.length === 0) return "";
  if (finished && weeks[0].minutes.length > 1) {
    const big = w => Math.abs(w.change) >= 5 && Math.abs(w.change) >= w.minutes[0] * 0.2;
    const up = weeks.filter(w => w.change > 0 && big(w)).sort((a, b) => b.change - a.change)[0];
    const down = weeks.filter(w => w.change < 0 && big(w)).sort((a, b) => a.change - b.change)[0];
    if (up && down) return genreShort(up.genre) + " grew. " + genreShort(down.genre) + " shrank.";
    if (up) return genreShort(up.genre) + " grew the most.";
    if (down) return genreShort(down.genre) + " shrank the most.";
    return "A steady month.";
  }
  return genreShort(weeks[0].genre) + " took the most time.";
}

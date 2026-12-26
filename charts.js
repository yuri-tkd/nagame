// CHARTS - draws the two Progress charts with plain SVG (no libraries).

const SVG_NS = "http://www.w3.org/2000/svg";

// Makes one SVG shape, e.g. addShape("circle", { r: 5 }, parent)
function addShape(tag, settings, parent) {
  const shape = document.createElementNS(SVG_NS, tag);
  for (const name in settings) shape.setAttribute(name, settings[name]);
  if (parent) parent.appendChild(shape);
  return shape;
}

// Hover text for a shape
function addHoverText(shape, text) {
  addShape("title", {}, shape).textContent = text;
}

// Turns seconds into "45s", "12m" or "1h 5m"
function formatAmount(seconds) {
  seconds = Math.round(seconds);
  if (seconds < 60) return seconds + "s";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + "m";
  return Math.floor(minutes / 60) + "h " + (minutes % 60) + "m";
}

// Labels on the left side of the chart. 90 -> "1:30", because "2m" would be wrong
function formatStep(seconds) {
  return seconds > 60 && seconds % 60 !== 0 ? formatTime(seconds) : formatAmount(seconds);
}

function showEmpty(box, text) {
  box.replaceChildren();
  const note = document.createElement("div");
  note.className = "empty";
  note.textContent = text;
  box.appendChild(note);
}

// Breaks "Science & Technology" into lines that fit inside a bubble.
// Tries smaller letters if needed. Returns null if it can't fit in 2 lines.
function fitName(name, space) {
  for (const size of [11, 10, 9]) {
    const letter = size * 0.56; // about how wide one letter is
    const lines = [];
    for (const word of name.split(" ")) {
      const last = lines.length - 1;
      if (last >= 0 && (lines[last] + " " + word).length * letter <= space) lines[last] += " " + word;
      else lines.push(word);
    }
    if (lines.length <= 2 && lines.every(line => line.length * letter <= space)) return { lines: lines, size: size };
  }
  return null;
}

// ---------- CHART 1: BUBBLES (bigger bubble = more time spent) ----------
// groups = [{ name: "Gaming", seconds: 1200 }, ...]
function drawBubbles(box, groups) {
  groups = groups.filter(g => g.seconds > 0).sort((a, b) => b.seconds - a.seconds);
  if (groups.length === 0) return showEmpty(box, "Nothing watched yet.");

  // Bubble AREA matches time, so the radius uses a square root
  const biggest = groups[0].seconds;
  const bubbles = groups.map(g => ({
    name: g.name,
    seconds: g.seconds,
    r: Math.max(9, 62 * Math.sqrt(g.seconds / biggest))
  }));

  // Place each bubble as close to the middle as it fits (walk out on a spiral)
  const gap = 4;
  const placed = [];
  for (const bubble of bubbles) {
    for (let turn = 0; ; turn += 0.15) {
      const distance = placed.length === 0 ? 0 : turn * 4;
      bubble.x = Math.cos(turn) * distance;
      bubble.y = Math.sin(turn) * distance * 0.75; // a little wider than tall
      const overlaps = placed.some(p => Math.hypot(p.x - bubble.x, p.y - bubble.y) < p.r + bubble.r + gap);
      if (!overlaps) break;
    }
    placed.push(bubble);
  }

  // Fit everything into the picture
  const left = Math.min(...placed.map(b => b.x - b.r)) - 2;
  const right = Math.max(...placed.map(b => b.x + b.r)) + 2;
  const top = Math.min(...placed.map(b => b.y - b.r)) - 2;
  const bottom = Math.max(...placed.map(b => b.y + b.r)) + 2;
  const width = Math.max(right - left, 300);
  const middle = (left + right) / 2;

  box.replaceChildren();
  const svg = addShape("svg", {
    viewBox: [middle - width / 2, top, width, bottom - top].join(" "),
    role: "img",
    "aria-label": groups.map(g => g.name + " " + formatAmount(g.seconds)).join(", ")
  }, box);

  const unlabeled = [];
  for (const b of placed) {
    const group = addShape("g", {}, svg);
    addShape("circle", { class: "bubble", cx: b.x, cy: b.y, r: b.r }, group);
    addHoverText(group, b.name + ": " + formatAmount(b.seconds));
    // Split the name into at most 2 lines that fit inside the bubble
    const fit = fitName(b.name, b.r * 2 - 10);
    if (fit && b.r >= 24) {
      const lineHeight = fit.size + 2;
      const startY = b.y - (fit.lines.length - 1) * lineHeight / 2 - 2;
      fit.lines.forEach(function (line, i) {
        const text = addShape("text", { class: "bubble-name", x: b.x, y: startY + i * lineHeight }, group);
        text.style.fontSize = fit.size + "px";
        text.textContent = line;
      });
      addShape("text", { class: "bubble-time", x: b.x, y: startY + fit.lines.length * lineHeight }, group).textContent = formatAmount(b.seconds);
    } else {
      if (b.r >= 15) addShape("text", { class: "bubble-time", x: b.x, y: b.y + 4 }, group).textContent = formatAmount(b.seconds);
      unlabeled.push(b);
    }
  }

  // Bubbles too small for their name get it written underneath
  if (unlabeled.length > 0) {
    const also = document.createElement("div");
    also.className = "also";
    also.textContent = "Also: " + unlabeled.map(b => b.name + " " + formatAmount(b.seconds)).join(" · ");
    box.appendChild(also);
  }
}

// ---------- CHART 2: VIDEO LENGTHS (area chart) ----------
// points = [{ label: "10:15", seconds: 240, hover: "..." }, ...]
// minimum = videos under this are hidden right now (dashed line)
function drawLengths(box, points, minimum) {
  if (points.length === 0) return showEmpty(box, "Nothing watched yet.");

  const W = 320, H = 170;
  const pad = { left: 34, right: 12, top: 10, bottom: 22 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  // Pick nice steps for the minutes on the left side
  const highest = Math.max(...points.map(p => p.seconds), minimum, 60);
  const steps = [30, 60, 120, 300, 600, 900, 1800, 3600, 7200];
  const step = steps.find(s => highest / s <= 4) || 7200;
  const top = Math.ceil(highest / step) * step;

  const xOf = i => pad.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const yOf = seconds => pad.top + plotH - (seconds / top) * plotH;

  box.replaceChildren();
  const svg = addShape("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Lengths of the videos you watched" }, box);

  // Light grid lines with minute labels
  for (let value = 0; value <= top; value += step) {
    addShape("line", { class: "grid", x1: pad.left, x2: W - pad.right, y1: yOf(value), y2: yOf(value) }, svg);
    addShape("text", { class: "axis-text", x: pad.left - 6, y: yOf(value) + 3, "text-anchor": "end" }, svg).textContent = formatStep(value);
  }

  // The area and the line
  if (points.length > 1) {
    const linePath = points.map((p, i) => (i === 0 ? "M" : "L") + xOf(i) + "," + yOf(p.seconds)).join(" ");
    const areaPath = linePath + " L" + xOf(points.length - 1) + "," + yOf(0) + " L" + xOf(0) + "," + yOf(0) + " Z";
    addShape("path", { class: "area", d: areaPath }, svg);
    addShape("path", { class: "line", d: linePath }, svg);
  }

  // Dashed line: shorter videos are hidden right now
  if (minimum > 0) {
    addShape("line", { class: "minimum-line", x1: pad.left, x2: W - pad.right, y1: yOf(minimum), y2: yOf(minimum) }, svg);
  }

  // A dot for each point, with a bigger invisible area for hovering
  points.forEach(function (p, i) {
    const group = addShape("g", {}, svg);
    addShape("circle", { class: "hit", cx: xOf(i), cy: yOf(p.seconds), r: 10 }, group);
    addShape("circle", { class: "dot", cx: xOf(i), cy: yOf(p.seconds), r: 4 }, group);
    addHoverText(group, p.hover);
  });

  // A small key under the chart for the dashed line
  if (minimum > 0) {
    const key = document.createElement("div");
    key.className = "also";
    key.innerHTML = '<span class="dash-key"></span>Videos under ' + formatTime(minimum) + " are hidden";
    box.appendChild(key);
  }

  // First and last labels along the bottom
  const first = addShape("text", { class: "axis-text", x: xOf(0), y: H - 4, "text-anchor": points.length === 1 ? "middle" : "start" }, svg);
  first.textContent = points[0].label;
  if (points.length > 1) {
    addShape("text", { class: "axis-text", x: xOf(points.length - 1), y: H - 4, "text-anchor": "end" }, svg).textContent = points[points.length - 1].label;
  }
}

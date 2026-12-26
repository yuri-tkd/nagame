// SLIMES - small slimes drop first, then bigger ones squeeze into the gaps.
// Each slime is a ring of points held together like a soft balloon. We work out
// every moment once (makeSlimes), then play it back (playSlimes).

const SLIME_WIDTH = 344, SLIME_HEIGHT = 340;
const SLIME_ROOM = 88200;      // how much space all slimes fill before the last squeeze
const SLIME_FPS = 20, SLIME_STEPS = 40, SLIME_SECONDS = 7.6, SLIME_GRAVITY = 2600;
const SLIME_DROPS = [[2.95, 208], [2.15, 92], [1.5, 268], [0.95, 160], [0.45, 262], [0.15, 70]]; // [time, x], biggest first

const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = u => u * u * (3 - 2 * u);

function ringArea(x, y) {
  let sum = 0;
  for (let i = 0, n = x.length; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    sum += x[i] * y[j] - x[j] * y[i];
  }
  return sum / 2;
}

function makeSlime(size, dropTime, dropX) {
  const r = Math.sqrt(size / Math.PI);
  const n = Math.max(24, Math.floor(2 * Math.PI * r / 12));
  const s = { n: n, time: dropTime, rx: new Float64Array(n), ry: new Float64Array(n) };
  for (let i = 0; i < n; i++) {
    s.rx[i] = Math.cos(2 * Math.PI * i / n) * r;
    s.ry[i] = Math.sin(2 * Math.PI * i / n) * r;
  }
  const startX = Math.min(SLIME_WIDTH - 6 - r * 0.92, Math.max(6 + r * 0.92, dropX)); // very big slimes start in the middle
  s.x = s.rx.map(v => v * 0.92 + (r * 0.92 * 2 > SLIME_WIDTH - 12 ? SLIME_WIDTH / 2 : startX));
  s.y = s.ry.map(v => v * 1.08 - r * 1.1 - 4);
  s.oldX = s.x.slice();
  s.oldY = s.y.slice();
  s.area = Math.abs(ringArea(s.rx, s.ry));
  s.side = Math.hypot(s.rx[1] - s.rx[0], s.ry[1] - s.ry[0]);
  s.tx = new Float64Array(n);
  s.ty = new Float64Array(n);
  return s;
}

// Pushes the points of slime a that are inside slime b back out
function separate(a, b) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let i = 0; i < b.n; i++) {
    if (b.x[i] < left) left = b.x[i];
    if (b.x[i] > right) right = b.x[i];
    if (b.y[i] < top) top = b.y[i];
    if (b.y[i] > bottom) bottom = b.y[i];
  }
  const inside = [];
  for (let i = 0; i < a.n; i++) {
    const px = a.x[i], py = a.y[i];
    if (px <= left || px >= right || py <= top || py >= bottom) continue;
    let hit = false;
    for (let k = 0, j = b.n - 1; k < b.n; j = k++) {
      if ((b.y[k] > py) !== (b.y[j] > py) && px < b.x[k] + (py - b.y[k]) * (b.x[j] - b.x[k]) / (b.y[j] - b.y[k])) hit = !hit;
    }
    if (hit) inside.push(i);
  }
  for (const i of inside) {
    const px = a.x[i], py = a.y[i];
    let best = Infinity, edge = 0, along = 0, cx = 0, cy = 0;
    for (let k = 0; k < b.n; k++) {
      const j = k + 1 === b.n ? 0 : k + 1;
      const dx = b.x[j] - b.x[k], dy = b.y[j] - b.y[k];
      const t = clamp01(((px - b.x[k]) * dx + (py - b.y[k]) * dy) / Math.max(dx * dx + dy * dy, 1e-9));
      const x = b.x[k] + dx * t, y = b.y[k] + dy * t;
      const d = (x - px) * (x - px) + (y - py) * (y - py);
      if (d < best) { best = d; edge = k; along = t; cx = x; cy = y; }
    }
    const pushX = cx - px, pushY = cy - py;
    const j = edge + 1 === b.n ? 0 : edge + 1;
    const w0 = 1 - along, w1 = along, total = w0 * w0 + w1 * w1;
    a.x[i] += pushX * 0.5; a.y[i] += pushY * 0.5;
    b.x[edge] -= pushX * 0.5 * w0 / total; b.y[edge] -= pushY * 0.5 * w0 / total;
    b.x[j] -= pushX * 0.5 * w1 / total; b.y[j] -= pushY * 0.5 * w1 / total;
  }
}

function moveSlimes(slimes, dt, t, firmness) {
  const swell = 1 + 0.2 * smooth(clamp01((t - 3.55) / 1.7)); // the last squeeze
  const calm = 0.9992 - 0.06 * clamp01((t - 4.6) / 1.0);     // nothing trembles at the end
  for (const s of slimes) {
    const n = s.n, x = s.x, y = s.y;
    // Keep moving the way it was going, plus gravity
    let meanX = 0, meanY = 0;
    for (let i = 0; i < n; i++) { meanX += x[i] - s.oldX[i]; meanY += y[i] - s.oldY[i]; }
    meanX = meanX / n * calm; meanY = meanY / n * calm;
    for (let i = 0; i < n; i++) {
      let vx = (x[i] - s.oldX[i]) * calm, vy = (y[i] - s.oldY[i]) * calm;
      vx -= (vx - meanX) * 0.006; vy -= (vy - meanY) * 0.006;
      s.oldX[i] = x[i]; s.oldY[i] = y[i];
      x[i] += vx; y[i] += vy + SLIME_GRAVITY * dt * dt;
    }
    // The skin: neighbours stay the same distance apart
    const side = s.side * Math.sqrt(swell);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const j = i + 1 === n ? 0 : i + 1;
        const dx = x[j] - x[i], dy = y[j] - y[i], l = Math.hypot(dx, dy);
        const k = (l - side) / Math.max(l, 1e-9) * 0.08;
        s.tx[i] = dx * k; s.ty[i] = dy * k;
      }
      for (let i = 0; i < n; i++) {
        const j = i === 0 ? n - 1 : i - 1;
        x[i] += s.tx[i] - s.tx[j]; y[i] += s.ty[i] - s.ty[j];
      }
    }
    // The inside: it always keeps the same amount of slime
    let squares = 0;
    for (let i = 0; i < n; i++) {
      const next = i + 1 === n ? 0 : i + 1, prev = i === 0 ? n - 1 : i - 1;
      s.tx[i] = (y[next] - y[prev]) / 2; s.ty[i] = (x[prev] - x[next]) / 2;
      squares += s.tx[i] * s.tx[i] + s.ty[i] * s.ty[i];
    }
    const press = (ringArea(x, y) - s.area * swell) / Math.max(squares, 1e-9) * 0.5;
    for (let i = 0; i < n; i++) { x[i] -= s.tx[i] * press; y[i] -= s.ty[i] * press; }
    // Smooth corners
    for (let i = 0; i < n; i++) {
      const next = i + 1 === n ? 0 : i + 1, prev = i === 0 ? n - 1 : i - 1;
      s.tx[i] = ((x[next] + x[prev]) / 2 - x[i]) * 0.015; s.ty[i] = ((y[next] + y[prev]) / 2 - y[i]) * 0.015;
    }
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { x[i] += s.tx[i]; y[i] += s.ty[i]; cx += x[i]; cy += y[i]; }
    cx /= n; cy /= n;
    // Gently remember being round
    let turnA = 0, turnB = 0;
    for (let i = 0; i < n; i++) {
      turnA += s.rx[i] * (y[i] - cy) - s.ry[i] * (x[i] - cx);
      turnB += s.rx[i] * (x[i] - cx) + s.ry[i] * (y[i] - cy);
    }
    const angle = Math.atan2(turnA, turnB), cos = Math.cos(angle), sin = Math.sin(angle);
    for (let i = 0; i < n; i++) {
      x[i] += (cx + s.rx[i] * cos - s.ry[i] * sin - x[i]) * firmness;
      y[i] += (cy + s.rx[i] * sin + s.ry[i] * cos - y[i]) * firmness;
    }
  }
  for (const a of slimes) for (const b of slimes) if (a !== b) separate(a, b);
  // Walls, floor, and a lid that slowly comes down
  const lid = 3 - 260 * (1 - smooth(clamp01((t - 3.4) / 1.9)));
  const right = SLIME_WIDTH - 3, floor = SLIME_HEIGHT - 3;
  for (const s of slimes) {
    for (let i = 0; i < s.n; i++) {
      if (s.x[i] < 3 || s.x[i] > right) {
        s.x[i] = s.x[i] < 3 ? 3 : right;
        s.oldY[i] += (s.y[i] - s.oldY[i]) * 0.25;
      }
      if (s.y[i] > floor || s.y[i] < lid) {
        s.y[i] = s.y[i] > floor ? floor : lid;
        s.oldX[i] += (s.x[i] - s.oldX[i]) * 0.25;
      }
    }
  }
}

// Does the outline cross itself? A very big soft slime can fold into a figure 8.
// Tiny folds flat against a wall can't be seen, so they are fine.
function isTwisted([x, y]) {
  const n = x.length;
  const side = (a, b, c) => (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);
  for (let a = 0; a < n; a++) {
    const b = (a + 1) % n;
    for (let c = a + 2; c < n; c++) {
      const d = (c + 1) % n;
      if (d === a) continue;
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) {
        const loop = Math.abs(ringArea(x.slice(b, c + 1), y.slice(b, c + 1)));
        const whole = Math.abs(ringArea(x, y));
        if (loop > 60 && Math.abs(whole - loop) > 60) return true;
      }
    }
  }
  return false;
}

// sizes = parts of the whole, biggest first, e.g. [0.4, 0.3, 0.3]
// Starts soft. A quick crumple on landing is fine, but if a slime stays folded
// (more than 10 frames, half a second), it tries again with firmer slimes.
async function makeSlimes(sizes) {
  let frames = null;
  for (const firmness of [0.00007, 0.0004, 0.0015, 0.005, 0.015]) {
    frames = await dropSlimes(sizes, firmness);
    if (frames.every(slime => slime.filter(isTwisted).length <= 10)) break;
  }
  return frames;
}

// Works in small pieces, so the page never freezes. Gives back every frame.
async function dropSlimes(sizes, firmness) {
  const slimes = sizes.map((part, i) => makeSlime(part * SLIME_ROOM, ...SLIME_DROPS[i + 6 - sizes.length]));
  const count = Math.round(SLIME_SECONDS * SLIME_FPS) + 1;
  const dt = 1 / (SLIME_FPS * SLIME_STEPS);
  const raw = slimes.map(() => []);
  let t = 0, pause = performance.now();
  for (let f = 0; f < count; f++) {
    slimes.forEach((s, i) => raw[i].push([s.x.slice(), s.y.slice()]));
    for (let k = 0; k < SLIME_STEPS; k++) {
      const falling = slimes.filter(s => s.time <= t);
      if (falling.length) moveSlimes(falling, dt, t, firmness);
      t += dt;
    }
    if (performance.now() - pause > 12) {
      await new Promise(resolve => setTimeout(resolve, 0));
      pause = performance.now();
    }
  }
  // Average nearby frames near the end, so everything comes to rest softly
  return raw.map(function (frames) {
    return frames.map(function (frame, k) {
      const spread = 0.35 + 1.9 * clamp01((k / SLIME_FPS - 3.4) / 0.6);
      const x = new Float64Array(frame[0].length), y = new Float64Array(frame[0].length);
      let total = 0;
      for (let j = Math.max(0, k - 6); j < Math.min(count, k + 7); j++) {
        const w = Math.exp(-Math.pow((j - k) / spread, 2) / 2);
        total += w;
        for (let i = 0; i < x.length; i++) { x[i] += frames[j][0][i] * w; y[i] += frames[j][1][i] * w; }
      }
      return [x.map(v => v / total), y.map(v => v / total)];
    });
  });
}

// ---------- DRAWING ----------
function slimeOutline(x, y) {
  const n = x.length, mid = i => [(x[i] + x[(i + 1) % n]) / 2, (y[i] + y[(i + 1) % n]) / 2];
  const [startX, startY] = mid(n - 1);
  let d = "M" + startX.toFixed(1) + " " + startY.toFixed(1);
  for (let i = 0; i < n; i++) {
    const [mx, my] = mid(i);
    d += "Q" + x[i].toFixed(1) + " " + y[i].toFixed(1) + " " + mx.toFixed(1) + " " + my.toFixed(1);
  }
  return d + "Z";
}

function slimeCentre(x, y) {
  let area = 0, cx = 0, cy = 0;
  for (let i = 0, n = x.length; i < n; i++) {
    const j = (i + 1) % n, cross = x[i] * y[j] - x[j] * y[i];
    area += cross / 2; cx += (x[i] + x[j]) * cross; cy += (y[i] + y[j]) * cross;
  }
  return [cx / (6 * area), cy / (6 * area)];
}

// The point of the outline closest to one corner, for the shine
const SLIME_CORNERS = { tl: [-0.707, -0.707], tr: [0.707, -0.707], br: [0.707, 0.707] };
function slimeCorner(x, y, key) {
  const [ux, uy] = SLIME_CORNERS[key];
  let far = -Infinity;
  for (let i = 0; i < x.length; i++) far = Math.max(far, x[i] * ux + y[i] * uy);
  let total = 0, cx = 0, cy = 0;
  for (let i = 0; i < x.length; i++) {
    const w = Math.exp((x[i] * ux + y[i] * uy - far) / 6);
    total += w; cx += x[i] * w; cy += y[i] * w;
  }
  return [cx / total, cy / total];
}

// Every slime gets its own shine: [corner, drawing]
function shinePoint(key, r, inset) {
  const [ux, uy] = SLIME_CORNERS[key];
  return deg => [-ux * (inset + r) + r * Math.cos(deg * Math.PI / 180), -uy * (inset + r) + r * Math.sin(deg * Math.PI / 180)];
}
function shineArc(key, r, inset, from, to, width, opacity) {
  const at = shinePoint(key, r, inset), a = at(from), b = at(to);
  return `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}A${r} ${r} 0 0 1 ${b[0].toFixed(1)} ${b[1].toFixed(1)}" stroke="#ffffff" stroke-width="${width}" stroke-linecap="round" fill="none" opacity="${opacity}"/>`;
}
function shineDot(point, r, opacity) {
  return `<circle cx="${point[0].toFixed(1)}" cy="${point[1].toFixed(1)}" r="${r}" fill="#ffffff" opacity="${opacity}"/>`;
}
const SLIME_SHINES = [ // biggest slime first
  [["tl", shineArc("tl", 34, 11, 188, 258, 8, 0.6) + shineDot(shinePoint("tl", 34, 11)(278), 4.5, 0.6)], ["br", shineArc("br", 24, 10, 18, 72, 4, 0.35)]],
  [["tl", shineArc("tl", 28, 10, 212, 268, 7, 0.55) + shineDot(shinePoint("tl", 28, 10)(190), 4, 0.55) + shineDot(shinePoint("tl", 28, 10)(174), 2.4, 0.55)], ["br", shineArc("br", 20, 10, 25, 65, 3.5, 0.3)]],
  [["tr", shineArc("tr", 26, 10, 282, 348, 6, 0.65) + shineArc("tr", 17, 19, 298, 334, 3, 0.55)]],
  [["tl", (function () {
    const [x, y] = shinePoint("tl", 16, 9)(228), end = shinePoint("tl", 16, 9)(188);
    return `<ellipse cx="${x + 2}" cy="${y + 2}" rx="10" ry="5.5" transform="rotate(-42 ${x + 2} ${y + 2})" fill="#ffffff" opacity="0.6"/>` + shineDot([end[0] + 1, end[1] + 6], 3, 0.6);
  })()]],
  [["tl", shineDot(shinePoint("tl", 18, 11)(235), 5.5, 0.75) + shineDot(shinePoint("tl", 18, 11)(190), 3, 0.75)], ["br", shineArc("br", 14, 8, 20, 70, 3, 0.45)]],
  [["tl", shineArc("tl", 14, 9, 200, 250, 5, 0.6)]]
];

// slimes = [{ name, color, ink }], biggest first. Returns a function that stops the animation.
function playSlimes(svg, slimes, frames) {
  svg.replaceChildren();
  const make = (tag, parent) => parent.appendChild(document.createElementNS("http://www.w3.org/2000/svg", tag));
  const last = frames[0].length - 1;
  const parts = slimes.map(function (slime, i) {
    const body = make("path", svg);
    body.setAttribute("fill", slime.color);
    body.setAttribute("stroke", "#f6ead0");
    body.setAttribute("stroke-width", "2.5");
    const shines = SLIME_SHINES[i].map(function ([key, drawing]) {
      const group = make("g", svg);
      group.innerHTML = drawing;
      return { key: key, group: group };
    });
    const label = make("text", svg);
    label.textContent = slime.name;
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("font-weight", "700");
    label.setAttribute("fill", slime.ink);
    // Letters as big as fit once the slime has settled
    const width = Math.max(...frames[i][last][0]) - Math.min(...frames[i][last][0]);
    label.setAttribute("font-size", Math.min(width > 105 ? 15 : 13, Math.max(10, (width - 16) / (slime.name.length * 0.6))).toFixed(1));
    return { body: body, shines: shines, label: label };
  });

  function draw(seconds) {
    const position = Math.min(last, Math.max(0, seconds * SLIME_FPS));
    const k = Math.min(last - 1, Math.floor(position)), mix = position - k;
    parts.forEach(function (part, i) {
      const [x0, y0] = frames[i][k], [x1, y1] = frames[i][k + 1];
      const x = x0.map((v, j) => v + (x1[j] - v) * mix), y = y0.map((v, j) => v + (y1[j] - v) * mix);
      part.body.setAttribute("d", slimeOutline(x, y));
      const [cx, cy] = slimeCentre(x, y);
      part.label.setAttribute("x", cx.toFixed(1));
      part.label.setAttribute("y", (cy + 5).toFixed(1));
      for (const shine of part.shines) {
        const [sx, sy] = slimeCorner(x, y, shine.key);
        shine.group.setAttribute("transform", `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
      }
    });
  }

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    draw(SLIME_SECONDS);
    return function () {};
  }
  let request = 0;
  const begin = performance.now();
  const slow = SLIME_SECONDS - 1.5; // the last 1.5 seconds play over 3, slower and slower
  function next(now) {
    const seconds = (now - begin) / 1000;
    const u = clamp01((seconds - slow) / 3);
    draw(seconds < slow ? seconds : slow + 1.5 * (2 * u - u * u));
    if (u < 1) request = requestAnimationFrame(next);
  }
  request = requestAnimationFrame(next);
  return function () { cancelAnimationFrame(request); };
}

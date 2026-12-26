// RECAP CARD - the small "Your December is ready." card in the corner of YouTube's home page.
// It only shows on the home page, never while a video is playing.
//   See it -> opens the recap
//   Later  -> closes, comes back once on the next day, then stops asking
// After that, the dot on the icon and the button in the popup are still there.

(function () {
  const ID = "focus-steps-recap";
  let host = null;

  const leftover = document.getElementById(ID); // from before an update
  if (leftover) leftover.remove();

  const STYLE = `
    .card { position: fixed; right: 24px; bottom: 24px; width: 300px; box-sizing: border-box; padding: 20px;
      border-radius: 16px; background: #f6ead0; color: #33241a; box-shadow: 0 12px 40px rgba(51,36,26,0.30);
      font-family: "FS Inter", system-ui, sans-serif; animation: slide 0.7s cubic-bezier(.2,.9,.3,1) both; }
    .bars { display: flex; gap: 3px; margin-bottom: 12px; }
    .bars i { width: 6px; height: 12px; border-radius: 1px; }
    h2 { margin: 0 0 16px; font-family: "FS Zen", "FS Inter", system-ui, sans-serif; font-size: 20px; font-weight: 700; line-height: 1.3; }
    .buttons { display: flex; gap: 8px; }
    button { height: 40px; padding: 0 20px; border: 0; border-radius: 20px; font: 700 14px "FS Inter", system-ui, sans-serif; cursor: pointer; }
    .see { background: #9e3b40; color: #f6ead0; }
    .later { background: transparent; color: #33241a; }
    button:focus-visible { outline: 3px solid #33241a; outline-offset: 2px; }
    .gone { animation: leave 0.35s ease both; }
    @keyframes slide { from { opacity: 0; transform: translateY(40px); } }
    @keyframes leave { to { opacity: 0; transform: translateY(20px); } }
    @media (prefers-reduced-motion: reduce) { .card, .gone { animation: none; } }
  `;

  function loadFont(name, file) {
    fetch(chrome.runtime.getURL("fonts/" + file))
      .then(response => response.arrayBuffer())
      .then(function (data) {
        const font = new FontFace(name, data, { weight: "700" });
        document.fonts.add(font);
        return font.load();
      })
      .catch(function () {});
  }

  function close() {
    if (!host) return;
    const old = host;
    host = null;
    old.shadowRoot.querySelector(".card").classList.add("gone");
    setTimeout(() => old.remove(), 400);
  }

  function show(month, test) {
    loadFont("FS Zen", "zen-700.woff2");
    loadFont("FS Inter", "inter-700.woff2");
    host = document.createElement("div");
    host.id = ID;
    host.style.cssText = "position: fixed; inset: 0; z-index: 2147483646; pointer-events: none;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${STYLE}</style>
      <section class="card" style="pointer-events: auto" role="region" aria-label="Nagame recap">
        <div class="bars" aria-hidden="true">${["#7e9066", "#aeba93", "#deb04a", "#d6875a", "#b0737a"].map(c => `<i style="background: ${c}"></i>`).join("")}</div>
        <h2>Your ${recapMonthName(month)} is ready.</h2>
        <div class="buttons"><button type="button" class="see">See it</button><button type="button" class="later">Later</button></div>
      </section>`;
    root.querySelector(".see").addEventListener("click", async function () {
      const page = "recap/recap.html?month=" + month + (test ? "&preview=1" : "");
      const wait = new Promise(resolve => setTimeout(() => resolve("no answer"), 1500));
      const ask = chrome.runtime.sendMessage({ type: "openRecap", page: page }).catch(() => "failed");
      const answer = await Promise.race([ask, wait]);
      // If the background didn't open it, open it from here instead
      if (answer !== "opened") window.open(chrome.runtime.getURL(page), "_blank");
      close();
    });
    root.querySelector(".later").addEventListener("click", async function () {
      close();
      if (test) return;
      const saved = await chrome.storage.local.get("recapLater");
      const before = saved.recapLater && saved.recapLater.month === month ? saved.recapLater.times : 0;
      await chrome.storage.local.set({ recapLater: { month: month, times: before + 1, day: new Date().toDateString() } });
    });
    document.body.appendChild(host);
  }

  async function check() {
    if (!chrome.runtime || !chrome.runtime.id) { close(); return; } // old copy after an update
    const home = location.pathname === "/";
    const busy = document.fullscreenElement || document.querySelector("ytd-miniplayer[active]") || document.getElementById("focus-steps-welcome");
    if (host) {
      if (!home) close();
      return;
    }
    if (!home || busy || document.hidden) return;
    const saved = await chrome.storage.local.get(["state", "installedAt", "recapSeen", "recapLater", "recapTest"]);
    if (host) return;
    if (saved.recapTest) { // the test button on the settings page
      await chrome.storage.local.remove("recapTest");
      if (!host) show(recapMonthOf(new Date()), true);
      return;
    }
    if (!saved.state || !saved.state.on) return;
    const month = recapReadyMonth(saved, new Date());
    if (!month || (saved.recapSeen && saved.recapSeen >= month)) return;
    const later = saved.recapLater && saved.recapLater.month === month ? saved.recapLater : null;
    if (later && (later.times >= 2 || later.day === new Date().toDateString())) return;
    show(month, false);
  }

  // If you open the recap somewhere else, the card goes away
  chrome.storage.onChanged.addListener(function (changes) {
    if (changes.recapSeen && changes.recapSeen.newValue) close();
  });

  // YouTube changes pages without reloading, so look every 2 seconds
  const timer = setInterval(function () {
    if (!chrome.runtime || !chrome.runtime.id) { clearInterval(timer); close(); return; }
    check();
  }, 2000);
  check();
  chrome.runtime.sendMessage({ type: "checkRecap" }).catch(function () {}); // updates the dot on the icon
})();

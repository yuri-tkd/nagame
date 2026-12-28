// WELCOME - the card you see only the first time, on top of YouTube.
// Quote -> "Let's begin" -> channels to never hide (optional) -> one short message -> the card closes.
// It runs next to content.js on every YouTube page, and does nothing once you've seen it.

(function () {
  const ID = "focus-steps-welcome";
  let host = null;      // the card on the page (null = not showing)
  let clicked = false;  // did you press "Let's begin" in this tab?

  // A connect.js restart can leave an old card behind
  const leftover = document.getElementById(ID);
  if (leftover) leftover.remove();

  const STYLE = `
    .card { pointer-events: auto; position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
      width: min(92vw, max(520px, 64vw)); height: min(88vh, max(360px, 63vh));
      box-sizing: border-box; padding: 40px 6%; border-radius: 16px; overflow: hidden;
      background: #f6ead0; color: #33241a; box-shadow: 0 30px 80px rgba(51,36,26,0.30);
      display: grid; justify-items: center; align-items: center; text-align: center;
      font-family: "FS Inter", system-ui, sans-serif; outline: none; animation: rise 1.4s ease 0.2s both; }
    .card > * { grid-area: 1 / 1; }
    h1, .note { font-family: "FS Zen", "FS Inter", system-ui, sans-serif; font-weight: 700; text-wrap: balance; margin: 0; }
    h1 { max-width: 700px; font-size: clamp(28px, 3.2vw, 46px); line-height: 1.25; }
    button { margin-top: 40px; height: 52px; padding: 0 40px; border: 0; border-radius: 26px;
      background: #9e3b40; color: #f6ead0; font: 700 17px "FS Inter", system-ui, sans-serif; cursor: pointer; }
    .how { max-width: 640px; margin: 28px auto 0; font-size: 14px; line-height: 1.7; color: #6b5646; text-wrap: balance; }
    .how a { color: inherit; text-underline-offset: 3px; }
    .how a:hover { color: #33241a; }
    .how a:focus-visible { outline: 2px solid #33241a; outline-offset: 2px; }
    button:focus-visible { outline: 3px solid #33241a; outline-offset: 3px; }
    .note { max-width: 640px; font-size: clamp(22px, 2.4vw, 34px); line-height: 1.45; opacity: 0;
      animation: say 5s ease 0.7s both; }
    .out { animation: leave 0.7s ease both; pointer-events: none; }
    .gone { animation: leave 0.9s ease both; }
    h2 { font-family: "FS Zen", "FS Inter", system-ui, sans-serif; font-size: clamp(20px, 2vw, 28px); line-height: 1.35; margin: 0; text-wrap: balance; }
    .hint { font-size: 14px; color: #6b5646; margin: 10px 0 0; }
    .step { width: 100%; --picker-field: #fdf7e8; --picker-line: #c9b896; --picker-hover: #f0e2c2; --picker-focus: #33241a; }
    .next { margin-top: 24px; }
    @keyframes rise { from { opacity: 0; transform: translate(-50%, calc(-50% + 24px)); } }
    @keyframes say { 0% { opacity: 0; } 20%, 82% { opacity: 1; } 100% { opacity: 0; } }
    @keyframes leave { to { opacity: 0; visibility: hidden; } }
    @media (prefers-reduced-motion: reduce) {
      .card { animation: none; }
      .out { display: none; }
    }
  `;

  // The fonts come with the extension, so nothing is loaded from the internet
  function loadFont(name, weight, file) {
    fetch(chrome.runtime.getURL("fonts/" + file))
      .then(response => response.arrayBuffer())
      .then(function (data) {
        const font = new FontFace(name, data, { weight: weight });
        document.fonts.add(font);
        return font.load();
      })
      .catch(function () {}); // the system font is fine if this fails
  }

  function make(tag, className, text, parent) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    if (parent) parent.appendChild(element);
    return element;
  }

  // "Let's begin" means you agree to the Privacy Policy, and turns the app on
  async function begin() {
    const saved = await chrome.storage.local.get(["state", "installedAt"]);
    const state = saved.state || { version: 3, on: false, minimum: 0, round: [], history: [], lastRaiseDay: "" };
    state.on = true;
    state.savedBy = "welcome";
    // savesChannels: you agreed to the policy that includes channel names (version 1.2 and later)
    // countsCleared: the same for the number of hidden videos (version 1.3 and later)
    const changes = { state: state, welcomed: true, savesChannels: true, countsCleared: true, agreedAt: new Date().toISOString() };
    if (!saved.installedAt) changes.installedAt = new Date().toISOString();
    await chrome.storage.local.set(changes);
  }

  function close() {
    if (host) host.remove();
    host = null;
  }

  // The last message fades in and out, then the card closes
  function finish(card, screen) {
    make("p", "note", "Just watch like you always do. Your feed will slowly change with you.", card);
    setTimeout(function () { screen.className = "gone"; }, 5700);
    setTimeout(close, 6600);
  }

  // Optional: channels that are never hidden. The same list is on the settings page.
  async function askChannels(card, screen) {
    const step = make("div", "step", "", card);
    make("h2", "", "Any channels you never want hidden?", step);
    make("p", "hint", "Optional. Up to 5.", step);
    const place = make("div", "", "", step);
    const button = make("button", "next", "Skip", step);
    button.type = "button";
    button.addEventListener("click", function () {
      if (step.className === "out") return;
      step.className = "out";
      finish(card, screen);
    });
    const box = await showPicker(place, function (picked) { // see channels.js
      button.textContent = picked.length > 0 ? "Done" : "Skip";
    });
    box.focus({ preventScroll: true });
  }

  function show() {
    if (host || !document.body) return;
    loadFont("FS Zen", "700", "zen-700.woff2");
    loadFont("FS Inter", "700", "inter-700.woff2");
    loadFont("FS Inter", "400", "inter-400.woff2");

    clicked = false;
    host = make("div", "", "", null);
    host.id = ID;
    // Nothing covers the page around the card, so you can still click YouTube
    host.style.cssText = "position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;";
    const root = host.attachShadow({ mode: "open" });
    make("style", "", STYLE + PICKER_STYLE, root);
    const screen = make("div", "", "", root);
    const card = make("div", "card", "", screen);
    card.tabIndex = -1; // lets the keyboard start here without ringing the button
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Welcome to Nagame");

    const first = make("div", "", "", card);
    make("h1", "", "Good things take longer than a swipe.", first);
    const button = make("button", "", "Let's begin", first);
    button.type = "button";
    // Google asks us to say what is saved, before anything is saved
    const how = make("p", "how", "To set your pace, Nagame saves what you watch on YouTube, only on this computer.", first);
    make("br", "", "", how);
    how.append("By clicking \"Let's begin\", you agree to our ");
    const link = make("a", "", "Privacy Policy", how);
    link.href = chrome.runtime.getURL("privacy.html");
    link.target = "_blank";
    how.append(".");

    button.addEventListener("click", function () {
      if (clicked) return;
      clicked = true;
      begin();
      first.className = "out";
      askChannels(card, screen);
    });
    // Keys pressed on the card shouldn't also pause or skip the video behind it
    for (const type of ["keydown", "keypress", "keyup"]) {
      host.addEventListener(type, event => event.stopPropagation());
    }

    document.body.appendChild(host);
    card.focus({ preventScroll: true });
  }

  // Show it only if you haven't seen it, and only when you can actually see the page
  async function maybeShow() {
    if (!chrome.runtime || !chrome.runtime.id) return; // old copy after a reload
    if (document.hidden || document.fullscreenElement) return;
    const saved = await chrome.storage.local.get("welcomed");
    if (!saved.welcomed) show();
  }

  document.addEventListener("visibilitychange", maybeShow);
  document.addEventListener("fullscreenchange", maybeShow);
  chrome.storage.onChanged.addListener(function (changes) {
    if (!changes.welcomed) return;
    if (changes.welcomed.newValue) {
      if (!clicked) close(); // you pressed the button in another tab
    } else {
      maybeShow(); // "Show welcome again" on the settings page
    }
  });
  maybeShow();
})();

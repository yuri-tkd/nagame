// POPUP - what you see when you click the extension's icon: on and off,
// and a button for last month's recap when there is one.

const byId = id => document.getElementById(id);
const emptyState = { version: 3, on: false, minimum: 0, round: [], history: [], lastRaiseDay: "" };

function show(on) {
  byId("onSwitch").setAttribute("aria-checked", String(on));
}

byId("onSwitch").addEventListener("click", async function () {
  byId("onSwitch").classList.add("ready"); // slide only when you press it
  // Read the newest copy first, so nothing YouTube just saved is lost
  const saved = await chrome.storage.local.get(["state", "agreedAt"]);
  // Not started yet: YouTube shows the welcome card, and "Let's begin" turns it on
  if (!saved.agreedAt) {
    chrome.tabs.create({ url: "https://www.youtube.com/" });
    window.close();
    return;
  }
  const state = saved.state || emptyState;
  state.on = !state.on;
  state.savedBy = "popup";
  show(state.on);
  await chrome.storage.local.set({ state: state });
});

// If something else turns it on or off while this is open, show it
chrome.storage.onChanged.addListener(function (changes) {
  if (changes.state && changes.state.newValue) show(changes.state.newValue.on);
});

chrome.storage.local.get(["state", "installedAt", "agreedAt"]).then(function (saved) {
  show(Boolean(saved.state && saved.state.on && saved.agreedAt));
  const month = recapReadyMonth(saved, new Date());
  if (!month) return;
  byId("recapButton").textContent = "See your " + recapMonthName(month) + " recap";
  byId("recapButton").hidden = false;
  byId("recapButton").addEventListener("click", function () {
    chrome.tabs.create({ url: "recap/recap.html?month=" + month });
    window.close();
  });
});

// Reconnect any YouTube tab that stopped recording
connectTabs().then(function (allConnected) {
  byId("refreshText").hidden = allConnected;
});

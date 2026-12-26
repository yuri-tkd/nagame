// BACKGROUND - runs when the extension is installed or updated, and when YouTube asks
// it for something: opening the recap, or updating the dot on the icon.
importScripts("connect.js", "recap/when.js");
chrome.runtime.onInstalled.addListener(function () {
  saveInstallDate().then(saveAgreement).then(connectTabs).then(updateDot);
});
chrome.runtime.onStartup.addListener(updateDot);

chrome.runtime.onMessage.addListener(function (message, sender, answer) {
  if (message.type === "checkRecap") updateDot();
  if (message.type === "openRecap") {
    // Open it right next to the YouTube tab, in the same window
    chrome.tabs.create({ url: chrome.runtime.getURL(message.page), windowId: sender.tab.windowId, index: sender.tab.index + 1, active: true })
      .then(() => answer("opened"), () => answer("failed"));
    return true; // the answer comes a moment later
  }
});

// A small dot on the icon while a recap is waiting
async function updateDot() {
  const saved = await chrome.storage.local.get(["state", "installedAt", "recapSeen"]);
  const month = recapReadyMonth(saved, new Date());
  const waiting = month !== null && !(saved.recapSeen && saved.recapSeen >= month);
  await chrome.action.setBadgeBackgroundColor({ color: "#e2702c" });
  await chrome.action.setBadgeText({ text: waiting ? " " : "" });
}

// If you clicked "Let's begin" before version 0.13, that still counts as agreeing
async function saveAgreement() {
  const saved = await chrome.storage.local.get(["welcomed", "agreedAt"]);
  if (saved.welcomed && !saved.agreedAt) await chrome.storage.local.set({ agreedAt: new Date().toISOString() });
}

// Remembers when you started, for the monthly recap later.
// If you were already using the app, your first recorded video is the start.
async function saveInstallDate() {
  const saved = await chrome.storage.local.get(["installedAt", "state"]);
  if (saved.installedAt) return; // never changes once saved
  const history = (saved.state && saved.state.history) || [];
  const first = history.map(r => r.first_watched || r.date).filter(Boolean).sort()[0];
  await chrome.storage.local.set({ installedAt: first || new Date().toISOString() });
}

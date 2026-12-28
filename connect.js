// CONNECT - makes sure every open YouTube tab is running the newest copy.
// When the extension updates, tabs that were already open lose contact with it
// and stop recording. This finds those tabs and starts the app in them again,
// so nobody has to refresh YouTube.

// Returns true if every open YouTube tab is connected
async function connectTabs() {
  let allConnected = true;
  const tabs = await chrome.tabs.query({ url: "https://www.youtube.com/*" });
  for (const tab of tabs) {
    // Tabs that are loading or asleep start the app on their own
    if (tab.discarded || tab.status !== "complete") continue;
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "hello" });
      continue; // it answered, so it's connected
    } catch (error) {
      // no answer: start the app in this tab
    }
    try {
      await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ["style.css"] });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["genre.js", "content.js", "channels.js", "welcome.js", "recap/when.js", "recap/card.js"] });
    } catch (error) {
      allConnected = false;
    }
  }
  return allConnected;
}

// CHANNEL PICKER - type a name, then pick the right channel by its icon.
// Used in two places: the welcome card (welcome.js) and the settings page (options.js).
// The list is saved as allowedChannels: [{ name, handle, icon }]

const MAX_PICKED = 5;           // keep the same as MAX_CHANNELS in content.js
const LOOKUP_WAIT = 500;        // wait until you stop typing for half a second
const LOOKUP_RESULTS = 4;

const PICKER_STYLE = `
  .picker { position: relative; width: min(100%, 340px); margin: 14px auto 0; text-align: left; font-size: 14px; }
  .picker input { display: block; box-sizing: border-box; width: 100%; height: 42px; margin: 0; padding: 0 14px; font: inherit;
    color: inherit; background: var(--picker-field); border: 1px solid var(--picker-line); border-radius: 12px; }
  .picker input:focus-visible { outline: 2px solid var(--picker-focus); outline-offset: 1px; }
  .picker .results { position: absolute; z-index: 1; left: 0; right: 0; top: 46px; max-height: 164px; overflow: auto;
    background: var(--picker-field); border: 1px solid var(--picker-line); border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.18); }
  .picker .results:empty { display: none; }
  .picker .results button { display: flex; align-items: center; gap: 10px; box-sizing: border-box; width: 100%; height: 46px; margin: 0; padding: 0 12px;
    font: inherit; font-weight: 400; text-align: left; color: inherit; background: none; border: 0; border-radius: 0; cursor: pointer; }
  .picker .results button:hover, .picker .results button:focus-visible { background: var(--picker-hover); outline: none; }
  .picker .message { margin: 0; padding: 12px 14px; opacity: 0.75; }
  .picker img, .picker .no-icon { flex: none; width: 28px; height: 28px; border-radius: 50%; background: var(--picker-line); }
  .picker .words { min-width: 0; flex: 1; }
  .picker .words span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.3; }
  .picker .words .handle { font-size: 12px; opacity: 0.7; }
  .picker .picked { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .picker .chip { display: flex; align-items: center; gap: 6px; max-width: 100%; box-sizing: border-box; padding: 3px 4px 3px 3px;
    background: var(--picker-field); border: 1px solid var(--picker-line); border-radius: 18px; }
  .picker .chip .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .picker .chip button { flex: none; width: 24px; height: 24px; margin: 0; padding: 0; font: 16px/1 system-ui, sans-serif;
    color: inherit; background: none; border: 0; border-radius: 50%; cursor: pointer; }
  .picker .chip button:hover, .picker .chip button:focus-visible { background: var(--picker-hover); outline: none; }
`;

// Asks YouTube's own search for channels. "omit" = without your account, so it stays out of your search history.
async function findChannels(text) {
  const address = "https://www.youtube.com/results?sp=EgIQAg%3D%3D&search_query=" + encodeURIComponent(text);
  const page = await fetch(address, { credentials: "omit" }).then(response => response.text());
  const data = page.match(/var ytInitialData\s*=\s*(\{.*?\});<\/script>/s);
  if (!data) throw new Error("YouTube's page looks different");
  const found = [];
  function look(part) {
    if (!part || typeof part !== "object") return;
    if (part.channelRenderer) {
      found.push(part.channelRenderer);
      return;
    }
    for (const key in part) look(part[key]);
  }
  look(JSON.parse(data[1]));
  return found.slice(0, LOOKUP_RESULTS).map(function (channel) {
    const address = channel.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl || "";
    const icon = channel.thumbnail?.thumbnails?.[0]?.url || "";
    return {
      name: channel.title?.simpleText || "",
      handle: address.startsWith("/@") ? decodeURIComponent(address.slice(1)) : "",
      icon: icon.startsWith("//") ? "https:" + icon : icon
    };
  }).filter(channel => channel.name !== "");
}

// Builds the picker inside "parent". onChange gets the new list every time it changes.
async function showPicker(parent, onChange) {
  const saved = await chrome.storage.local.get("allowedChannels");
  let picked = Array.isArray(saved.allowedChannels) ? saved.allowedChannels : [];
  let timer = null;
  let turn = 0; // so a slow, old answer never replaces a newer one

  function add(tag, className, text, place) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    place.appendChild(element);
    return element;
  }
  function addIcon(channel, place) {
    if (!channel.icon) return add("span", "no-icon", "", place);
    const image = add("img", "", "", place);
    image.alt = "";
    image.src = channel.icon;
  }

  const picker = add("div", "picker", "", parent);
  const box = add("input", "", "", picker);
  box.type = "text";
  box.autocomplete = "off";
  box.spellcheck = false;
  box.setAttribute("aria-label", "Channel name");
  const results = add("div", "results", "", picker);
  const chips = add("div", "picked", "", picker);

  function closeResults() {
    clearTimeout(timer);
    turn = turn + 1;
    results.replaceChildren();
  }

  function change(list) {
    picked = list;
    chrome.storage.local.set({ allowedChannels: picked });
    showPicked();
    onChange(picked);
  }

  function showPicked() {
    chips.replaceChildren();
    for (const channel of picked) {
      const chip = add("div", "chip", "", chips);
      addIcon(channel, chip);
      add("span", "name", channel.name, chip);
      const remove = add("button", "", "\u00d7", chip);
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + channel.name);
      remove.addEventListener("click", function () {
        change(picked.filter(other => other !== channel));
        box.focus({ preventScroll: true });
      });
    }
    box.disabled = picked.length >= MAX_PICKED;
    box.placeholder = box.disabled ? "That's 5. Remove one to add another." : "Channel name";
  }

  function pick(channel) {
    const same = other => channel.handle ? other.handle === channel.handle : other.name === channel.name;
    box.value = "";
    closeResults();
    if (picked.length < MAX_PICKED && !picked.some(same)) change([...picked, channel]);
    if (!box.disabled) box.focus({ preventScroll: true });
  }

  function addResult(channel, detail) {
    const row = add("button", "", "", results);
    row.type = "button";
    addIcon(channel, row);
    const words = add("span", "words", "", row);
    add("span", "", channel.name, words);
    if (detail) add("span", "handle", detail, words);
    row.addEventListener("click", () => pick(channel));
  }

  async function lookUp(text) {
    const mine = turn;
    let found = null;
    try {
      found = await findChannels(text);
    } catch (error) {
      // no internet, or YouTube changed: you can still add the name as you typed it
    }
    if (mine !== turn) return;
    results.replaceChildren();
    if (found && found.length === 0) add("p", "message", "No channel found", results);
    if (found) for (const channel of found) addResult(channel, channel.handle);
    else addResult({ name: text, handle: text.startsWith("@") ? text : "", icon: "" }, "Couldn't check. Add it as typed");
  }

  box.addEventListener("input", function () {
    closeResults();
    const text = box.value.trim();
    if (text.length < 2) return;
    add("p", "message", "Looking...", results);
    timer = setTimeout(() => lookUp(text), LOOKUP_WAIT);
  });
  picker.addEventListener("keydown", function (event) {
    if (event.isComposing) return; // still choosing Japanese characters
    const rows = [...results.querySelectorAll("button")];
    const place = rows.indexOf(event.target);
    if (event.key === "Escape") closeResults();
    if (event.key === "Enter" && event.target === box && rows.length > 0) {
      event.preventDefault();
      rows[0].click();
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && rows.length > 0) {
      event.preventDefault();
      const next = place + (event.key === "ArrowDown" ? 1 : -1);
      (rows[next] || (next < 0 ? box : rows[rows.length - 1])).focus();
    }
  });

  showPicked();
  onChange(picked);
  return box;
}

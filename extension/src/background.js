/** Background service worker — context menu + offscreen document orchestration. */

const OFFSCREEN_URL = "offscreen.html";

let offscreenReady = false;

async function ensureOffscreen() {
  if (offscreenReady) return;
  const existing = await chrome.offscreen.hasDocument();
  if (!existing) {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ["DOM_SCRAPING"],
      justification: "Run fasttext WASM for text classification",
    });
  }
  offscreenReady = true;
}

async function classify(text) {
  await ensureOffscreen();
  return chrome.runtime.sendMessage({ type: "offscreen-predict", text });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "analyze-slop",
    title: "Analyze for AI slop",
    contexts: ["selection"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "analyze-slop") return;
  const text = info.selectionText;
  if (!text) return;
  const result = await classify(text);
  await chrome.storage.session.set({ lastResult: { ...result, text } });
  chrome.tabs.sendMessage(tab.id, { type: "highlight", ...result });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "predict") {
    classify(msg.text).then(sendResponse);
    return true;
  }
  if (msg.type === "auto-analyze") {
    classify(msg.text).then(sendResponse);
    return true;
  }
});

export {};

// The classifier runs in an offscreen document, not here: onnxruntime-web's wasm
// backend uses dynamic import() internally, which ServiceWorkerGlobalScope forbids.
let offscreenReady: Promise<void> | null = null;

async function ensureOffscreenDocument() {
  if (offscreenReady) return offscreenReady;
  offscreenReady = (async () => {
    const existing = await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    });
    if (existing.length > 0) return;
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: [chrome.offscreen.Reason.WORKERS],
      justification: "Run the transformers.js text classification model",
    });
  })();
  return offscreenReady;
}

ensureOffscreenDocument();

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "analyze-slop",
    title: "Analyze for AI slop",
    contexts: ["selection"],
  });
  chrome.contextMenus.create({
    id: "analyze-all",
    title: "Analyze all text on page",
    contexts: ["page"],
  });
  ensureOffscreenDocument();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "analyze-slop") {
    chrome.tabs.sendMessage(tab!.id!, { type: "analyze", text: info.selectionText })
      .catch(() => {});
  } else if (info.menuItemId === "analyze-all") {
    chrome.tabs.sendMessage(tab!.id!, { type: "analyze-all" })
      .catch(() => {});
  }
});

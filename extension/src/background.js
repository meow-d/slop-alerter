const DEBUG = __DEV__;

let worker = null;
let ready = false;
const pending = new Map();
let nextId = 0;

function initWorker() {
  worker = new Worker(chrome.runtime.getURL("worker.js"), { type: "module" });
  worker.onmessage = (e) => {
    const { type, id, label, confidence, error } = e.data;
    if (type === "ready") {
      ready = true;
      console.log("[slop] model loaded");
    } else if (type === "result" && pending.has(id)) {
      if (DEBUG) console.log("[slop] result", id, label, confidence);
      pending.get(id)({ label, confidence });
      pending.delete(id);
    } else if (type === "error") {
      console.error("[slop]", error);
    }
  };
}

function predict(text) {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    if (DEBUG) console.log("[slop] predict", id, text.slice(0, 80));
    worker.postMessage({ type: "predict", text, id });
  });
}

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
  initWorker();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "analyze-slop") {
    chrome.tabs.sendMessage(tab.id, { type: "analyze", text: info.selectionText });
  } else if (info.menuItemId === "analyze-all") {
    chrome.tabs.sendMessage(tab.id, { type: "analyze-all" });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "predict") return;
  if (!ready) {
    if (DEBUG) console.log("[slop] predict requested but model not ready");
    return;
  }
  predict(msg.text).then((result) => {
    sendResponse(result);
  });
  return true;
});

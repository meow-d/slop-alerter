import { getFastTextClass, getFastTextModule, FastTextModel } from "fasttext.wasm.js/common";
import { getSettings } from "./settings.ts";

declare const __DEV__: boolean;
const DEBUG = __DEV__;

// hardcoded for testing: which classifier handles "predict" messages. "transformers"
// is handled by offscreen.ts instead of here, since its wasm backend uses dynamic
// import(), which service workers forbid.
const BACKEND: "fasttext" | "transformers" = "fasttext";

type Prediction = { label: "ai" | "human"; confidence: number };

let model: FastTextModel | null = null;
let loading: Promise<void> | null = null;

async function loadFastTextModel() {
  if (model) return;
  if (loading) return loading;

  loading = (async () => {
    try {
      const base = import.meta.url;
      const wasmUrl = new URL("./fasttext/core/fastText.common.wasm", base).href;
      const modelUrl = new URL("./model.bin", base).href;

      if (DEBUG) console.log("[slop bg] loading fasttext wasm from", wasmUrl);
      const FastText = await getFastTextClass({
        getFastTextModule: () => getFastTextModule({ wasmPath: wasmUrl }),
      });
      const ft = new FastText();
      model = await ft.loadModel(modelUrl);
      if (DEBUG) console.log("[slop bg] fasttext model loaded");
    } catch (e) {
      console.error("[slop bg] loadFastTextModel failed:", e);
      loading = null; // allow retry
    }
  })();

  return loading;
}

function predictFastText(text: string, threshold: number): Prediction {
  if (!model) return { label: "human", confidence: 0 };
  const result = model.predict(text, 2, 0);
  const probs: Record<string, number> = {};
  for (let i = 0; i < result.size(); i++) {
    const [prob, label] = result.get(i);
    probs[label] = prob;
  }
  const aiProb = probs["__label__ai"] ?? 0;
  const humanProb = probs["__label__human"] ?? 0;
  if (DEBUG) console.log("[slop] predict", "ai:", aiProb, "human:", humanProb);
  return {
    label: aiProb >= threshold && aiProb > humanProb ? "ai" : "human",
    confidence: Math.max(aiProb, humanProb),
  };
}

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

function initBackend() {
  if (BACKEND === "fasttext") loadFastTextModel();
  else ensureOffscreenDocument();
}

// Load on every service worker startup, not just install
initBackend();

chrome.runtime.onInstalled.addListener(({ reason }) => {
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
  initBackend();

  if (reason === "install" && !DEBUG) chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
});

/** Content script is statically injected on supported sites; elsewhere (generic
 *  fallback), inject it on demand via activeTab so we don't need a broad host
 *  permission just for the manual "Analyze" context menu commands. */
async function ensureContentScript(tabId: number, frameId: number) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "ping" }, { frameId });
    if (DEBUG) console.log("[slop bg] ping ok, content script already present in frame", frameId);
  } catch (e) {
    if (DEBUG) console.log("[slop bg] ping failed, injecting into frame", frameId, e);
    await chrome.scripting.insertCSS({ target: { tabId, frameIds: [frameId] }, files: ["content.css"] });
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ["content.js"] });
    if (DEBUG) console.log("[slop bg] injected content script into frame", frameId);
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  // Selection can happen inside an iframe (e.g. Word Online's editing surface),
  // so target the frame the context menu was actually opened in.
  const frameId = info.frameId ?? 0;
  if (DEBUG) console.log("[slop bg] context menu clicked", info.menuItemId, "tab", tab.id, "frame", frameId, "frameUrl", info.frameUrl);
  try {
    await ensureContentScript(tab.id, frameId);
  } catch (e) {
    console.error("[slop bg] failed to ensure content script in frame", frameId, e);
    return;
  }
  if (info.menuItemId === "analyze-slop") {
    chrome.tabs.sendMessage(tab.id, { type: "analyze", text: info.selectionText }, { frameId })
      .catch((e) => console.error("[slop bg] failed to send analyze message", e));
  } else if (info.menuItemId === "analyze-all") {
    chrome.tabs.sendMessage(tab.id, { type: "analyze-all" }, { frameId })
      .catch((e) => console.error("[slop bg] failed to send analyze-all message", e));
  }
});

chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

if (BACKEND === "fasttext") {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type !== "predict") return;
    if (DEBUG) console.log("[slop bg] predict request received, text length:", msg.text?.length);
    (async () => {
      if (!model) {
        if (DEBUG) console.log("[slop bg] model not ready, waiting for load...");
        await loadFastTextModel();
      }
      if (!model) {
        console.error("[slop bg] model still not ready after load attempt");
        sendResponse({ label: "human", confidence: 0 });
        return;
      }
      const { threshold } = await getSettings();
      sendResponse(predictFastText(msg.text, threshold));
    })();
    return true; // keep port open for async response
  });
}

import { getFastTextClass, getFastTextModule, FastTextModel } from "fasttext.wasm.js/common";

declare const __DEV__: boolean;
const DEBUG = __DEV__;

type Prediction = { label: "ai" | "human"; confidence: number };

let model: FastTextModel | null = null;
let loading: Promise<void> | null = null;

async function loadModel() {
  if (model) return;
  if (loading) return loading;

  loading = (async () => {
    try {
      const base = import.meta.url;
      const wasmUrl = new URL("./fasttext/core/fastText.common.wasm", base).href;
      const modelUrl = new URL("./model.bin", base).href;

      console.log("[slop bg] loading wasm from", wasmUrl);
      console.log("[slop bg] loading model from", modelUrl);

      const FastText = await getFastTextClass({
        getFastTextModule: () => getFastTextModule({ wasmPath: wasmUrl }),
      });
      console.log("[slop bg] fasttext class ready");
      const ft = new FastText();
      model = await ft.loadModel(modelUrl);
      console.log("[slop bg] model loaded");
    } catch (e) {
      console.error("[slop bg] loadModel failed:", e);
      loading = null; // allow retry
    }
  })();

  return loading;
}

// Load on every service worker startup, not just install
loadModel();

function predict(text: string): Promise<Prediction> {
  return new Promise((resolve) => {
    if (!model) {
      resolve({ label: "human", confidence: 0 });
      return;
    }
    const result = model.predict(text, 2, 0);
    const probs: Record<string, number> = {};
    for (let i = 0; i < result.size(); i++) {
      const [prob, label] = result.get(i);
      probs[label] = prob;
    }
    const aiProb = probs["__label__ai"] ?? 0;
    const humanProb = probs["__label__human"] ?? 0;
    if (DEBUG) console.log("[slop] predict", "ai:", aiProb, "human:", humanProb);
    const THRESHOLD = 0.75;
    resolve({
      label: aiProb >= THRESHOLD && aiProb > humanProb ? "ai" : "human",
      confidence: Math.max(aiProb, humanProb),
    });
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
  loadModel();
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

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type !== "predict") return;
  console.log("[slop bg] predict request received, text length:", msg.text?.length);
  (async () => {
    if (!model) {
      console.log("[slop bg] model not ready, waiting for load...");
      await loadModel();
    }
    if (!model) {
      console.error("[slop bg] model still not ready after load attempt");
      sendResponse({ label: "human", confidence: 0 });
      return;
    }
    sendResponse(await predict(msg.text));
  })();
  return true; // keep port open for async response
});

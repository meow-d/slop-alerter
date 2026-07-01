import { getFastTextClass, getFastTextModule } from "fasttext.wasm.js/dist/main/common.mjs";

const DEBUG = __DEV__;

let model = null;
let loading = null;

async function loadModel() {
  if (model) return;
  if (loading) return loading;

  loading = (async () => {
    const base = import.meta.url;
    const wasmUrl = new URL("./fasttext/core/fastText.common.wasm", base).href;
    const modelUrl = new URL("./model.bin", base).href;

    if (DEBUG) console.log("[slop] loading wasm from", wasmUrl);
    if (DEBUG) console.log("[slop] loading model from", modelUrl);

    const FastText = await getFastTextClass({
      getFastTextModule: () => getFastTextModule({ wasmPath: wasmUrl }),
    });
    const ft = new FastText();
    model = await ft.loadModel(modelUrl);
    if (DEBUG) console.log("[slop] model loaded");
  })();

  return loading;
}

function predict(text) {
  return new Promise((resolve) => {
    if (!model) {
      resolve({ label: "human", confidence: 0 });
      return;
    }
    const result = model.predict(text, 2, 0);
    if (DEBUG) console.log("[slop] raw result", result.size(), result.get(0), JSON.stringify(result.get(0)));
    const probs = {};
    for (let i = 0; i < result.size(); i++) {
      const pair = result.get(i);
      probs[pair.second] = pair.first;
    }
    const aiProb = probs["__label__ai"] ?? 0;
    const humanProb = probs["__label__human"] ?? 0;
    if (DEBUG) console.log("[slop] predict", "ai:", aiProb, "human:", humanProb);
    resolve({
      label: aiProb > humanProb ? "ai" : "human",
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
    chrome.tabs.sendMessage(tab.id, { type: "analyze", text: info.selectionText })
      .catch(() => {});
  } else if (info.menuItemId === "analyze-all") {
    chrome.tabs.sendMessage(tab.id, { type: "analyze-all" })
      .catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "predict") return;
  if (!model) {
    if (DEBUG) console.log("[slop] predict requested but model not ready");
    return;
  }
  predict(msg.text).then((result) => {
    sendResponse(result);
  });
  return true;
})

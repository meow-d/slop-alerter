/** Offscreen document — loads fasttext WASM and runs predictions. */

import { FastText } from "./fasttext/index.mjs";

let ft = null;

async function init() {
  ft = await FastText.create({
    corePath: "./fasttext/core/fasttext.mjs",
    wasmPath: "./fasttext/core/fasttext.wasm",
  });
  const resp = await fetch(chrome.runtime.getURL("model.bin"));
  const buf = new Uint8Array(await resp.arrayBuffer());
  ft.loadModel(buf);
  console.log("[slop] model loaded");
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type !== "offscreen-predict") return;
  if (!ft) {
    sendResponse({ error: "model not loaded" });
    return;
  }
  const result = ft.predict(msg.text, 2, 0);
  const aiProb = result.get("__label__ai") ?? 0;
  const humanProb = result.get("__label__human") ?? 0;
  const label = aiProb > humanProb ? "ai" : "human";
  const confidence = Math.max(aiProb, humanProb);
  sendResponse({ label, confidence });
});

init();

/** Web worker — loads fasttext WASM + model, runs predictions. */

import { FastText } from "./fasttext/index.mjs";

let ft = null;

async function init() {
  const base = import.meta.url;
  const coreUrl = new URL("./fasttext/core/fasttext.mjs", base).href;
  const wasmUrl = new URL("./fasttext/core/fasttext.wasm", base).href;
  ft = await FastText.create({ corePath: coreUrl, wasmPath: wasmUrl });
  const resp = await fetch(new URL("./model.bin", base).href);
  ft.loadModel(new Uint8Array(await resp.arrayBuffer()));
  postMessage({ type: "ready" });
}

self.onmessage = (e) => {
  if (e.data.type !== "predict" || !ft) return;
  const result = ft.predict(e.data.text, 2, 0);
  const aiProb = result.get("__label__ai") ?? 0;
  const humanProb = result.get("__label__human") ?? 0;
  postMessage({
    type: "result",
    id: e.data.id,
    label: aiProb > humanProb ? "ai" : "human",
    confidence: Math.max(aiProb, humanProb),
  });
};

init().catch((err) => postMessage({ type: "error", error: String(err) }));

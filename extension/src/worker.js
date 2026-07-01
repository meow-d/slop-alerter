import { getFastTextClass, getFastTextModule } from "./fasttext/main/common.mjs";

const DEBUG = __DEV__;

let model = null;

async function init() {
  const base = import.meta.url;
  const wasmUrl = new URL("./fasttext/core/fastText.common.wasm", base).href;
  const modelUrl = new URL("./model.bin", base).href;

  if (DEBUG) console.log("[slop] worker loading wasm from", wasmUrl);
  if (DEBUG) console.log("[slop] worker loading model from", modelUrl);

  const FastText = await getFastTextClass({
    getFastTextModule: () => getFastTextModule({ wasmPath: wasmUrl }),
  });
  const ft = new FastText();
  model = await ft.loadModel(modelUrl);
  if (DEBUG) console.log("[slop] worker model loaded");
  postMessage({ type: "ready" });
}

self.onmessage = (e) => {
  if (e.data.type !== "predict" || !model) return;
  if (DEBUG) console.log("[slop] worker predict", e.data.id, e.data.text.slice(0, 80));
  const result = model.predict(e.data.text, 2, 0);
  const aiProb = result.get("__label__ai") ?? 0;
  const humanProb = result.get("__label__human") ?? 0;
  if (DEBUG) console.log("[slop] worker result", e.data.id, "ai:", aiProb, "human:", humanProb);
  postMessage({
    type: "result",
    id: e.data.id,
    label: aiProb > humanProb ? "ai" : "human",
    confidence: Math.max(aiProb, humanProb),
  });
};

init().catch((err) => postMessage({ type: "error", error: String(err) }));

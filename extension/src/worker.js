import { getFastTextClass, getFastTextModule } from "./fasttext/main/common.mjs";

let model = null;

async function init() {
  const base = import.meta.url;
  const wasmUrl = new URL("./fasttext/core/fastText.common.wasm", base).href;
  const modelUrl = new URL("./model.bin", base).href;

  const FastText = await getFastTextClass({
    getFastTextModule: () => getFastTextModule({ wasmPath: wasmUrl }),
  });
  const ft = new FastText();
  model = await ft.loadModel(modelUrl);
  postMessage({ type: "ready" });
}

self.onmessage = (e) => {
  if (e.data.type !== "predict" || !model) return;
  const result = model.predict(e.data.text, 2, 0);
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

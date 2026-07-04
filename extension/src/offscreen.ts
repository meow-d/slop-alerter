import { pipeline, env, type TextClassificationPipeline } from "@huggingface/transformers";

declare const __DEV__: boolean;
const DEBUG = __DEV__;

// hardcoded for testing: "wasm" runs everywhere, "webgpu" needs GPU access
const DEVICE: "wasm" | "webgpu" = "wasm";

type Prediction = { label: "ai" | "human"; confidence: number };

let classifier: TextClassificationPipeline | null = null;
let loading: Promise<void> | null = null;

async function loadModel() {
  if (classifier) return;
  if (loading) return loading;

  loading = (async () => {
    try {
      env.backends.onnx.wasm!.wasmPaths = new URL("./ort/", import.meta.url).href;

      if (DEBUG) console.log("[slop offscreen] loading transformers.js pipeline, device:", DEVICE);
      classifier = (await pipeline("text-classification", "onnx-community/tmr-ai-text-detector-ONNX", {
        device: DEVICE,
      })) as TextClassificationPipeline;
      if (DEBUG) console.log("[slop offscreen] model loaded");
    } catch (e) {
      console.error("[slop offscreen] loadModel failed:", e);
      loading = null; // allow retry
    }
  })();

  return loading;
}

loadModel();

async function predict(text: string): Promise<Prediction> {
  if (!classifier) return { label: "human", confidence: 0 };
  const results = (await classifier(text, { top_k: 2 })) as { label: string; score: number }[];
  const probs: Record<string, number> = {};
  for (const { label, score } of results) probs[label] = score;
  const aiProb = probs["ai"] ?? 0;
  const humanProb = probs["human"] ?? 0;
  if (DEBUG) console.log("[slop] predict", "ai:", aiProb, "human:", humanProb);
  const THRESHOLD = 0.75;
  return {
    label: aiProb >= THRESHOLD && aiProb > humanProb ? "ai" : "human",
    confidence: Math.max(aiProb, humanProb),
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type !== "predict") return;
  if (DEBUG) console.log("[slop offscreen] predict request received, text length:", msg.text?.length);
  (async () => {
    if (!classifier) {
      if (DEBUG) console.log("[slop offscreen] model not ready, waiting for load...");
      await loadModel();
    }
    if (!classifier) {
      console.error("[slop offscreen] model still not ready after load attempt");
      sendResponse({ label: "human", confidence: 0 });
      return;
    }
    sendResponse(await predict(msg.text));
  })();
  return true; // keep port open for async response
});

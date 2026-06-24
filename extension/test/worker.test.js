// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, statSync } from "fs";
import { fileURLToPath } from "url";

const ftDir = new URL("../node_modules/fasttext.wasm/dist/", import.meta.url);
const coreUrl = new URL("./core/fasttext.mjs", ftDir).href;
const wasmUrl = new URL("./core/fasttext.wasm", ftDir).href;

const mlDir = fileURLToPath(new URL("../../ml/", import.meta.url));
const modelFtz = `${mlDir}model.ftz`;
const modelBin = `${mlDir}model.bin`;
const modelPath = existsSync(modelFtz) ? modelFtz : modelBin;

const modelSize = existsSync(modelPath) ? statSync(modelPath).size : 0;
const MAX_MODEL_SIZE = 100 * 1024 * 1024; // 100MB — unquantized model is too large for WASM

describe.skipIf(!existsSync(modelPath) || modelSize > MAX_MODEL_SIZE)("fasttext inference", () => {
  it("loads model and predicts labels", async () => {
    const { FastText } = await import(new URL("./index.mjs", ftDir).href);
    const ft = await FastText.create({ corePath: coreUrl, wasmPath: wasmUrl });
    ft.loadModel(new Uint8Array(readFileSync(modelPath)));

    const result = ft.predict("This is a test sentence to classify.", 2, 0);
    expect(result.get("__label__ai")).toBeDefined();
    expect(result.get("__label__human")).toBeDefined();
  }, 30000);
});

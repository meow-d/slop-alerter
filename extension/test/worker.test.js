// @vitest-environment node
import { describe, it, expect } from "vitest";
import { existsSync, statSync } from "fs";
import { fileURLToPath } from "url";

const ftDir = new URL("../node_modules/fasttext.wasm.js/dist/", import.meta.url);

const mlDir = fileURLToPath(new URL("../../ml/", import.meta.url));
const modelFtz = `${mlDir}model.ftz`;
const modelBin = `${mlDir}model.bin`;
const modelPath = existsSync(modelFtz) ? modelFtz : modelBin;

const modelSize = existsSync(modelPath) ? statSync(modelPath).size : 0;
const MAX_MODEL_SIZE = 150 * 1024 * 1024;

describe.skipIf(!existsSync(modelPath) || modelSize > MAX_MODEL_SIZE)("fasttext inference", () => {
  it("loads model and predicts labels", async () => {
    const { getFastTextClass, getFastTextModule } = await import(
      new URL("./main/node.mjs", ftDir).href
    );

    const wasmUrl = new URL("./core/fastText.node.wasm", ftDir).href;
    const modelUrl = new URL(`file://${modelPath}`).href;

    const FastText = await getFastTextClass({
      getFastTextModule: () => getFastTextModule({ wasmPath: wasmUrl }),
    });
    const ft = new FastText();
    const model = await ft.loadModel(modelUrl);

    const result = model.predict("This is a test sentence to classify.", 2, 0);
    expect(result.get("__label__ai")).toBeDefined();
    expect(result.get("__label__human")).toBeDefined();
  }, 30000);
});

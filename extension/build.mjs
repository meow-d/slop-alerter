import { copyFileSync, cpSync, mkdirSync, existsSync, rmSync } from "fs";

const SRC = "src";
const DIST = "dist";
const FT = "node_modules/fasttext.wasm.js/dist";

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

for (const f of [
  "manifest.json",
  "background.js",
  "content.js",
  "content.css",
  "worker.js",
]) {
  copyFileSync(`${SRC}/${f}`, `${DIST}/${f}`);
}

cpSync(`${FT}`, `${DIST}/fasttext`, { recursive: true });

const ftzPath = "../ml/model.ftz";
const binPath = "../ml/model.bin";
if (existsSync(ftzPath)) {
  copyFileSync(ftzPath, `${DIST}/model.bin`);
  console.log("✓ model.ftz copied (quantized)");
} else if (existsSync(binPath)) {
  copyFileSync(binPath, `${DIST}/model.bin`);
  console.warn("⚠ using unquantized model.bin — run train.py to generate model.ftz");
} else {
  console.warn("⚠ no model found — run `uv run python train.py` in ml/ first");
}

console.log("✓ build complete → dist/");

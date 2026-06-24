/**
 * Build script — copies source + fasttext.wasm dist + model to dist/.
 * No bundler needed; the offscreen document uses ES modules directly.
 */
import { copyFileSync, cpSync, mkdirSync, existsSync } from "fs";

const SRC = "src";
const DIST = "dist";
const FT = "node_modules/fasttext.wasm/dist";

mkdirSync(`${DIST}/fasttext/core`, { recursive: true });

// source files
for (const f of [
  "manifest.json",
  "background.js",
  "content.js",
  "content.css",
  "popup.html",
  "popup.js",
  "offscreen.html",
  "offscreen.js",
]) {
  copyFileSync(`${SRC}/${f}`, `${DIST}/${f}`);
}

// fasttext.wasm runtime files (skip the default language model)
copyFileSync(`${FT}/index.mjs`, `${DIST}/fasttext/index.mjs`);
cpSync(`${FT}/core`, `${DIST}/fasttext/core`, { recursive: true });

// trained model — prefer quantized .ftz (much smaller for browser extension)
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

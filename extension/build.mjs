import { copyFileSync, cpSync, mkdirSync, existsSync, rmSync, readFileSync, writeFileSync } from "fs";
import { build } from "esbuild";

const SRC = "src";
const DIST = "dist";
const FT = "node_modules/fasttext.wasm.js/dist";
const DEV = process.argv.includes("--dev");

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

for (const f of ["manifest.json", "content.css"]) {
  let content = readFileSync(`${SRC}/${f}`, "utf8");
  content = content.replaceAll("__DEV__", DEV ? "true" : "false");
  writeFileSync(`${DIST}/${f}`, content);
}

const esbuildOpts = {
  bundle: true,
  format: /** @type {"esm"} */ ("esm"),
  define: { __DEV__: DEV ? "true" : "false" },
};

// bundle inlines the dynamic import() inside fasttext.wasm.js, which service workers forbid
await build({
  ...esbuildOpts,
  entryPoints: [`${SRC}/background.ts`],
  outfile: `${DIST}/background.js`,
  external: ["*.wasm", "fs/promises", "url", "http"],
});

await build({
  ...esbuildOpts,
  entryPoints: [`${SRC}/content.ts`],
  outfile: `${DIST}/content.js`,
});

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

console.log(`✓ build complete → dist/ (${DEV ? "dev" : "prod"})`);

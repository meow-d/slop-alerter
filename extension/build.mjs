import { copyFileSync, cpSync, mkdirSync, existsSync, rmSync, readFileSync, writeFileSync } from "fs";
import { build } from "esbuild";

const SRC = "src";
const DIST = "dist";
const FT = "node_modules/fasttext.wasm.js/dist";
const DEV = process.argv.includes("--dev");

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

for (const f of ["manifest.json", "content.css", "welcome.html"]) {
  let content = readFileSync(`${SRC}/${f}`, "utf8");
  content = content.replaceAll("__DEV__", DEV ? "true" : "false");
  writeFileSync(`${DIST}/${f}`, content);
}

cpSync("images", `${DIST}/images`, { recursive: true });

const esbuildOpts = {
  bundle: true,
  format: /** @type {"esm"} */ ("esm"),
  define: { __DEV__: DEV ? "true" : "false" },
};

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

await build({
  ...esbuildOpts,
  entryPoints: [`${SRC}/welcome.ts`],
  outfile: `${DIST}/welcome.js`,
});

cpSync(`${FT}`, `${DIST}/fasttext`, { recursive: true });

const ftzPath = "../ml/model/model.ftz";
const binPath = "../ml/model/model.bin";
if (existsSync(ftzPath)) {
  copyFileSync(ftzPath, `${DIST}/model.bin`);
  console.log("✓ model.ftz copied (quantized)");
} else if (existsSync(binPath)) {
  copyFileSync(binPath, `${DIST}/model.bin`);
  console.warn("⚠ using unquantized model.bin — run train.py to generate model.ftz");
} else {
  console.warn("⚠ no fasttext model found — run `uv run python train.py` in ml/ first");
}

console.log(`✓ build complete → dist/ (${DEV ? "dev" : "prod"})`);

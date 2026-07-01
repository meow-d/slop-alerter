import { Block, toMarkdown } from "../utils.ts";

const MIN_CHARS = 100;
// text density filter. to skip elements that are mostly links (nav, footer, etc.)
const MIN_TEXT_RATIO = 0.5;

function textDensity(el: Element): number {
  const total = el.textContent?.length ?? 0;
  if (!total) return 0;
  const linked = Array.from(el.querySelectorAll("a"))
    .reduce((n, a) => n + (a.textContent?.length ?? 0), 0);
  return 1 - linked / total;
}

export function matches(): boolean {
  return true; // fallback
}

export function getBlocks(): Block[] {
  // Prefer explicit <article> elements; fall back to large <main> or <body> as one block
  const articles = Array.from(document.querySelectorAll("article"));
  if (articles.length) {
    return articles
      .filter((el) => (el.textContent?.length ?? 0) >= MIN_CHARS && textDensity(el) >= MIN_TEXT_RATIO)
      .map((el) => ({ text: toMarkdown(el), elements: [el] }));
  }

  const main = document.querySelector("main") ?? document.body;
  const text = toMarkdown(main);
  return text.length >= MIN_CHARS ? [{ text, elements: [main] }] : [];
}

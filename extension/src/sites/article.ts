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

// drop nested containers that are mostly links (nav, recirculation grids, etc.)
// before converting to markdown, so they don't dilute the real content
function stripLowDensitySubtrees(el: Element): Element {
  const clone = el.cloneNode(true) as Element;
  for (const c of Array.from(clone.querySelectorAll("div, section, ul, nav, aside, footer"))) {
    if (!clone.contains(c)) continue; // already removed along with an ancestor
    if (c.querySelectorAll("a").length >= 2 && textDensity(c) < MIN_TEXT_RATIO) c.remove();
  }
  return clone;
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
      .map((el) => ({ text: toMarkdown(stripLowDensitySubtrees(el)), elements: [el] }));
  }

  const main = document.querySelector("main") ?? document.body;
  const text = toMarkdown(stripLowDensitySubtrees(main));
  return text.length >= MIN_CHARS ? [{ text, elements: [main] }] : [];
}

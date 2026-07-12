import { Block, toMarkdown } from "../utils.ts";

const MIN_CHARS = 30;

export function matches(): boolean {
  return location.hostname === "github.com";
}

export function getBlocks(): Block[] {
  const bodies = Array.from(document.querySelectorAll('[data-testid="markdown-body"], article.markdown-body'))
    .map((el) => ({ text: toMarkdown(el), elements: [el] }));

  const desc = document.querySelector('[data-partial-name="codeViewRepoRoute.Sidebar"] p');
  const descBlock = desc ? [{ text: toMarkdown(desc), elements: [desc] }] : [];

  return [...bodies, ...descBlock].filter((b) => b.text.length >= MIN_CHARS);
}

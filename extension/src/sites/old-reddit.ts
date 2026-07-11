import { Block, toMarkdown } from "../utils.ts";

const MIN_CHARS = 20;

export function matches(): boolean {
  return location.hostname === "old.reddit.com";
}

export function getBlocks(): Block[] {
  return Array.from(document.querySelectorAll(".md"))
    .map((el) => ({ text: toMarkdown(el), elements: [el] }))
    .filter((b) => b.text.length >= MIN_CHARS);
}

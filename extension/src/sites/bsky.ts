import { Block, toMarkdown } from "../utils.ts";

const POST_SELECTOR = '[data-testid^="feedItem-by-"],[data-testid^="postThreadItem-by-"]';
const MIN_CHARS = 30;

export function matches(): boolean {
  return location.hostname === "bsky.app";
}

export function getBlocks(): Block[] {
  return Array.from(document.querySelectorAll(POST_SELECTOR))
    .map((el) => ({ text: toMarkdown(el), elements: [el] }))
    .filter((b) => b.text.length >= MIN_CHARS);
}

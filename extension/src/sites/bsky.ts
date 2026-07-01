import { Block } from "../utils.ts";

const POST_SELECTOR = '[data-testid^="feedItem-by-"],[data-testid^="postThreadItem-by-"]';
const MIN_CHARS = 30;

function postText(el: Element): string {
  return Array.from(el.querySelectorAll('[data-testid="postText"]'))
    .map((s) => s.textContent?.trim() ?? "")
    .filter(Boolean)
    .join("\n");
}

export function matches(): boolean {
  return location.hostname === "bsky.app";
}

export function getBlocks(): Block[] {
  return Array.from(document.querySelectorAll(POST_SELECTOR))
    .map((el) => ({ text: postText(el), elements: [el] }))
    .filter((b) => b.text.length >= MIN_CHARS);
}

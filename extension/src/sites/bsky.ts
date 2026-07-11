import { Block, toMarkdown } from "../utils.ts";

const POST_SELECTOR = '[data-testid^="feedItem-by-"],[data-testid^="postThreadItem-by-"]';
// The actual post text node. Bluesky used to tag it data-testid="postText";
// newer markup instead uses data-word-wrap="1". Match both for safety.
const TEXT_SELECTOR = '[data-testid="postText"], [data-word-wrap="1"]';
const MIN_CHARS = 30;

export function matches(): boolean {
  return location.hostname === "bsky.app";
}

export function getBlocks(): Block[] {
  return Array.from(document.querySelectorAll(POST_SELECTOR))
    .map((el) => {
      const textEls = Array.from(el.querySelectorAll(TEXT_SELECTOR));
      return { text: textEls.map(toMarkdown).join("\n"), elements: textEls };
    })
    .filter((b) => b.text.length >= MIN_CHARS);
}

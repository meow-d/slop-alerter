import { Block, toMarkdown } from "../utils.ts";

const BSKY_CLIENTS = ['bsky.app', 'witchsky.app', 'blacksky.community']
const POST_SELECTOR = '[data-testid^="feedItem-by-"],[data-testid^="postThreadItem-by-"]';
const TEXT_SELECTOR = '[data-testid="postText"], [data-word-wrap="1"]';
const MIN_CHARS = 30;

export function matches(): boolean {
  return BSKY_CLIENTS.includes(location.hostname);
}

export function getBlocks(): Block[] {
  return Array.from(document.querySelectorAll(POST_SELECTOR))
    .map((el) => {
      const textEls = Array.from(el.querySelectorAll(TEXT_SELECTOR));
      return { text: textEls.map(toMarkdown).join("\n"), elements: textEls };
    })
    .filter((b) => b.text.length >= MIN_CHARS);
}

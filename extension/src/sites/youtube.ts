import { Block, toMarkdown } from "../utils.ts";

const COMMENT_SELECTOR = "ytd-comment-view-model ytd-expander yt-attributed-string";
const DESC_SELECTOR = "#description yt-attributed-string";
const MIN_CHARS = 30;

export function matches(): boolean {
  return location.hostname.endsWith("youtube.com");
}

export function getBlocks(): Block[] {
  const comments = Array.from(document.querySelectorAll(COMMENT_SELECTOR))
    .map((el) => ({ text: toMarkdown(el), elements: [el] }));

  const desc = document.querySelector(DESC_SELECTOR);
  const descBlock = desc ? [{ text: toMarkdown(desc), elements: [desc] }] : [];

  return [...comments, ...descBlock].filter((b) => b.text.length >= MIN_CHARS);
}

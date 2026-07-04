import { Block } from "../utils.ts";

const MIN_CHARS = 30;

/**
 * Extract text from a tweetText element.
 *
 * Twitter renders tweet text as spans inside a [data-testid="tweetText"]
 * container.  Newlines are literal text nodes (not <br>), so we preserve
 * them.  Emoji are <img> elements with alt text.
 */
function tweetText(el: Element): string {
  let text = "";
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? "";
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const e = node as Element;
      const tag = e.tagName.toLowerCase();
      if (tag === "img") {
        // Emoji: use alt text
        text += e.getAttribute("alt") ?? "";
      } else if (tag === "br") {
        text += "\n";
      } else {
        // Recurse into spans, etc.
        text += tweetText(e);
      }
    }
  }
  return text;
}

export function matches(): boolean {
  return location.hostname === "twitter.com" || location.hostname === "x.com";
}

export function getBlocks(): Block[] {
  return Array.from(document.querySelectorAll('[data-testid="tweetText"]'))
    .map((el) => ({ text: tweetText(el).trim(), elements: [el] }))
    .filter((b) => b.text.length >= MIN_CHARS);
}

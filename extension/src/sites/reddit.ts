import { Block, toMarkdown } from "../utils.ts";

function postText(el: Element): string {
  const parts: string[] = [];
  const title = el.getAttribute("post-title");
  if (title) parts.push(title);
  const body = el.querySelector('[id$="-post-rtjson-content"]');
  const bodyText = body ? toMarkdown(body) : "";
  if (bodyText) parts.push(bodyText);
  return parts.join("\n\n");
}

export function matches(): boolean {
  return location.hostname.endsWith("reddit.com");
}

function getOldRedditBlocks(): Block[] {
  return Array.from(document.querySelectorAll(".md"))
    .map((el) => ({ text: toMarkdown(el), elements: [el] }))
    .filter((b) => b.text.length >= 20);
}

export function getBlocks(): Block[] {
  if (location.hostname === "old.reddit.com") return getOldRedditBlocks();

  const posts = Array.from(document.querySelectorAll("shreddit-post"))
    .map((el) => ({ text: postText(el), elements: [el] }))
    .filter((b) => b.text.length >= 20);

  const comments = Array.from(document.querySelectorAll("shreddit-comment"))
    .map((el) => {
      const body = el.querySelector('[id$="-comment-rtjson-content"]');
      return { text: body ? toMarkdown(body) : "", elements: body ? [body] : [] };
    })
    .filter((b) => b.text.length >= 80);

  return [...posts, ...comments];
}

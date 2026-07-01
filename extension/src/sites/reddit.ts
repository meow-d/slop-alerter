import { Block, toMarkdown } from "../utils.ts";

function postText(el: Element): string {
  const parts: string[] = [];

  const title = el.getAttribute("post-title");
  if (title) parts.push(title);

  const body = el.querySelector("shreddit-post-text-body");
  if (body) {
    const clone = body.cloneNode(true) as Element;
    clone.querySelectorAll("[slot='post-flair']").forEach((e) => e.remove());
    const md = toMarkdown(clone);
    if (md) parts.push(md);
  }

  return parts.join("\n\n");
}

export function matches(): boolean {
  return location.hostname.endsWith("reddit.com");
}

export function getBlocks(): Block[] {
  const posts = Array.from(document.querySelectorAll("shreddit-post"))
    .map((el) => ({ text: postText(el), elements: [el] }))
    .filter((b) => b.text.length >= 50);

  const comments = Array.from(document.querySelectorAll("shreddit-comment"))
    .map((el) => {
      const body = el.querySelector('[id$="-comment-rtjson-content"]');
      return { text: body?.textContent?.trim() ?? "", elements: [el] };
    })
    .filter((b) => b.text.length >= 50);

  return [...posts, ...comments];
}

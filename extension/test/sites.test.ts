// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as reddit from "../src/sites/reddit.ts";
import * as oldReddit from "../src/sites/old-reddit.ts";
import * as bsky from "../src/sites/bsky.ts";
import * as twitter from "../src/sites/twitter.ts";
import * as youtube from "../src/sites/youtube.ts";
import * as article from "../src/sites/article.ts";

function loadFixture(name: string): string {
  return readFileSync(resolve(__dirname, "fixtures", name), "utf-8");
}

/**
 * Reddit's real HTML wraps the comment tree inside a `<template for="...">`
 * element that a `suspense-replace` custom element swaps into the DOM at
 * runtime.  jsdom does not execute custom-element JS, so the template content
 * is never moved into the main document.  This helper manually "hydrates"
 * every `<template>` into the DOM so the selectors can find the comments.
 */
function hydrateTemplates(doc: Document) {
  for (const tpl of Array.from(doc.querySelectorAll("template"))) {
    const content = tpl.content;
    if (!content || content.childNodes.length === 0) continue;
    // Move template children into the parent (replacing the template)
    const parent = tpl.parentElement;
    if (!parent) continue;
    while (content.firstChild) {
      parent.insertBefore(content.firstChild, tpl);
    }
    tpl.remove();
  }
}

function setHostname(hostname: string) {
  Object.defineProperty(window, "location", {
    value: { hostname },
    writable: true,
  });
}

function printBlocks(label: string, blocks: { text: string; elements: Element[] }[]) {
  console.log(`\n=== ${label} ===`);
  console.log(`Blocks extracted: ${blocks.length}\n`);

  let postCount = 0;
  let commentCount = 0;

  for (const block of blocks) {
    const el = block.elements[0];
    const tag = el.tagName.toLowerCase();
    const isPost = tag === "shreddit-post";
    const isComment = tag === "shreddit-comment";
    const kind = isPost ? `POST #${++postCount}` : isComment ? `COMMENT #${++commentCount}` : `BLOCK #${postCount + commentCount + 1}`;

    console.log(`\n--- ${kind} (${tag}) ---`);
    console.log(`  length: ${block.text.length} chars`);
    console.log(`  text:\n${block.text}`);
    console.log(`--- end ${kind} ---\n`);
  }

  console.log(`\nTotal: ${postCount} posts, ${commentCount} comments extracted\n`);
}


// reddit
describe("reddit integration", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setHostname("www.reddit.com");
  });

  it("matches on reddit.com", () => {
    expect(reddit.matches()).toBe(true);
  });

  it("extracts and prints post text from reddit-post fixture", () => {
    document.body.innerHTML = loadFixture("reddit-post.html");
    hydrateTemplates(document);

    const blocks = reddit.getBlocks();
    const posts = document.querySelectorAll("shreddit-post");
    const comments = document.querySelectorAll("shreddit-comment");

    console.log(`\n--- reddit-post.html DOM summary ---`);
    console.log(`  shreddit-post elements: ${posts.length}`);
    console.log(`  shreddit-comment elements: ${comments.length}`);
    console.log(`  blocks (>=50 chars): ${blocks.length}`);

    printBlocks("Reddit Post Fixture", blocks);

    expect(blocks.length).toBeGreaterThan(0);
  });

  it("extracts and prints post text from reddit-home fixture", () => {
    document.body.innerHTML = loadFixture("reddit-home.html");
    hydrateTemplates(document);

    const blocks = reddit.getBlocks();
    const posts = document.querySelectorAll("shreddit-post");
    const comments = document.querySelectorAll("shreddit-comment");

    console.log(`\n--- reddit-home.html DOM summary ---`);
    console.log(`  shreddit-post elements: ${posts.length}`);
    console.log(`  shreddit-comment elements: ${comments.length}`);
    console.log(`  blocks (>=50 chars): ${blocks.length}`);

    printBlocks("Reddit Home Fixture", blocks);

    expect(blocks.length).toBeGreaterThan(0);
  });

});

// old reddit
describe("old reddit integration", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setHostname("old.reddit.com");
  });

  it("extracts post and comment text via .md", () => {
    document.body.innerHTML = `
      <div class="usertext-body">
        <div class="md"><p>This is the self-text of an old reddit post, long enough to pass the twenty character minimum.</p></div>
      </div>
      <div class="comment">
        <div class="usertext-body">
          <div class="md"><p>This is a top-level comment on old reddit, also long enough to pass the filter.</p></div>
        </div>
      </div>
      <div class="side">
        <div class="md">short</div>
      </div>
    `;

    const blocks = oldReddit.getBlocks();

    expect(blocks.length).toBe(2);
    expect(blocks[0].text).toContain("self-text");
    expect(blocks[1].text).toContain("top-level comment");
  });
});

// bluesky
describe("bsky integration", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setHostname("bsky.app");
  });

  it("matches on bsky.app", () => {
    expect(bsky.matches()).toBe(true);
  });

  it("does not match on other hostnames", () => {
    setHostname("twitter.com");
    expect(bsky.matches()).toBe(false);
  });

  it("extracts and prints post text from synthetic bsky feed HTML", () => {
    // Synthetic HTML matching the selectors in bsky.ts:
    //   [data-testid^="feedItem-by-"], [data-testid^="postThreadItem-by-"]
    //   [data-testid="postText"]
    document.body.innerHTML = `
      <div data-testid="feedItem-by-alice.bsky.social">
        <div data-testid="postText">This is a long enough post from Alice about the state of decentralized social media and the AT Protocol. It should exceed the 30 char minimum.</div>
      </div>
      <div data-testid="feedItem-by-bob.bsky.social">
        <div data-testid="postText">Bob here with another post that is long enough to pass the filter. Bluesky is pretty cool and I enjoy using it every day.</div>
      </div>
      <div data-testid="postThreadItem-by-carol.bsky.social">
        <div data-testid="postText">Carol's thread reply here, also long enough to pass the minimum character threshold for the bsky integration filter.</div>
      </div>
      <div data-testid="feedItem-by-short.bsky.social">
        <div data-testid="postText">too short</div>
      </div>
      <div data-testid="feedItem-by-empty.bsky.social">
        <div data-testid="postText"></div>
      </div>
    `;

    const blocks = bsky.getBlocks();

    console.log(`\n--- bsky synthetic feed ---`);
    console.log(`  feedItem elements: ${document.querySelectorAll('[data-testid^="feedItem-by-"]').length}`);
    console.log(`  postThreadItem elements: ${document.querySelectorAll('[data-testid^="postThreadItem-by-"]').length}`);
    console.log(`  blocks (>=30 chars): ${blocks.length}`);

    printBlocks("Bluesky Synthetic Feed", blocks);

    expect(blocks.length).toBe(3);
    expect(blocks[0].text).toContain("Alice");
    expect(blocks[1].text).toContain("Bob");
    expect(blocks[2].text).toContain("Carol");
  });

  it("extracts multi-paragraph post text correctly", () => {
    document.body.innerHTML = `
      <div data-testid="feedItem-by-multi.bsky.social">
        <div data-testid="postText">First paragraph of a multi-paragraph post that is long enough.</div>
        <div data-testid="postText">Second paragraph, also long enough to be meaningful on its own.</div>
      </div>
    `;

    const blocks = bsky.getBlocks();
    expect(blocks.length).toBe(1);
    expect(blocks[0].text).toContain("First paragraph");
    expect(blocks[0].text).toContain("Second paragraph");
    expect(blocks[0].text).toContain("\n");
  });

  it("excludes username/handle/timestamp chrome, matching current bsky markup (data-word-wrap, no data-testid=postText)", () => {
    document.body.innerHTML = `
      <div role="link" tabindex="0" data-testid="postThreadItem-by-meribel123.bsky.social">
        <a href="/profile/meribel123.bsky.social">meribel123.bsky.social</a>
        <a href="/profile/meribel123.bsky.social">&nbsp;@meribel123.bsky.social</a>
        <a href="/profile/meribel123.bsky.social/post/3mqd6dxv7ck22">8h</a>
        <div dir="auto" data-word-wrap="1">This reply is long enough to pass the thirty character minimum filter.</div>
        <button aria-label="Reply (0 replies)">Reply</button>
      </div>
    `;

    const blocks = bsky.getBlocks();
    expect(blocks.length).toBe(1);
    expect(blocks[0].text).toBe("This reply is long enough to pass the thirty character minimum filter.");
    expect(blocks[0].text).not.toContain("meribel123");
    expect(blocks[0].text).not.toContain("Reply");
  });
});

// twitter
describe("twitter integration", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setHostname("twitter.com");
  });

  it("matches on twitter.com", () => {
    expect(twitter.matches()).toBe(true);
  });

  it("matches on x.com", () => {
    setHostname("x.com");
    expect(twitter.matches()).toBe(true);
  });

  it("does not match on other hostnames", () => {
    setHostname("reddit.com");
    expect(twitter.matches()).toBe(false);
  });

  it("extracts and prints tweet text from twitter fixture", () => {
    document.body.innerHTML = loadFixture("twitter-post.html");

    const blocks = twitter.getBlocks();
    const tweetEls = document.querySelectorAll('[data-testid="tweetText"]');

    console.log(`\n--- twitter.html DOM summary ---`);
    console.log(`  tweetText elements: ${tweetEls.length}`);
    console.log(`  blocks (>=30 chars): ${blocks.length}`);

    printBlocks("Twitter Fixture", blocks);

    expect(blocks.length).toBeGreaterThan(0);
  });

  it("preserves newlines and emoji from tweet text", () => {
    document.body.innerHTML = `
      <div data-testid="tweetText">
        <span>Line one with enough text to pass the filter</span>
        <br>
        <span>Line two also has enough text for the minimum</span>
        <img alt="😂" src="/emoji.png">
        <img alt="🔥" src="/emoji2.png">
      </div>
    `;

    const blocks = twitter.getBlocks();
    expect(blocks.length).toBe(1);
    expect(blocks[0].text).toContain("Line one");
    expect(blocks[0].text).toContain("Line two");
    expect(blocks[0].text).toContain("😂");
    expect(blocks[0].text).toContain("🔥");
  });

  it("filters out short tweets", () => {
    document.body.innerHTML = `
      <div data-testid="tweetText"><span>too short</span></div>
      <div data-testid="tweetText"><span>This tweet is long enough to pass the thirty character minimum filter</span></div>
    `;

    const blocks = twitter.getBlocks();
    expect(blocks.length).toBe(1);
    expect(blocks[0].text).toContain("long enough");
  });
});

// youtube
describe("youtube integration", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setHostname("www.youtube.com");
  });

  it("matches on www.youtube.com", () => {
    expect(youtube.matches()).toBe(true);
  });

  it("does not match on other hostnames", () => {
    setHostname("reddit.com");
    expect(youtube.matches()).toBe(false);
  });

  it("extracts comments and video description from synthetic markup", () => {
    document.body.innerHTML = `
      <div id="description">
        <yt-attributed-string>In this video we walk through the entire process of setting up a local LLM inference server, from picking hardware to benchmarking throughput.</yt-attributed-string>
      </div>
      <ytd-comment-view-model>
        <ytd-expander>
          <yt-attributed-string>This is a well thought out comment that is long enough to pass the thirty character minimum filter for youtube comments.</yt-attributed-string>
        </ytd-expander>
      </ytd-comment-view-model>
      <ytd-comment-view-model>
        <ytd-expander>
          <yt-attributed-string>too short</yt-attributed-string>
        </ytd-expander>
      </ytd-comment-view-model>
    `;

    const blocks = youtube.getBlocks();

    console.log(`\n--- youtube synthetic markup ---`);
    console.log(`  blocks (>=30 chars): ${blocks.length}`);
    printBlocks("Youtube Synthetic", blocks);

    expect(blocks.length).toBe(2);
    expect(blocks[0].text).toContain("well thought out comment");
    expect(blocks[1].text).toContain("local LLM inference server");
  });
});

// generic article
describe("article integration", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    // article.matches() always returns true (fallback)
    setHostname("example.com");
  });

  it("always matches (fallback)", () => {
    expect(article.matches()).toBe(true);
  });

  it("extracts and prints text from <article> elements", () => {
    document.body.innerHTML = `
      <article>
        <h1>Why Local LLMs Matter</h1>
        <p>Local large language models are becoming increasingly capable. With tools like llama.cpp and Ollama, anyone can run a model on their own hardware without sending data to a remote server.</p>
        <p>This has significant privacy implications. Your data never leaves your machine, and you have full control over the inference process.</p>
      </article>
      <article>
        <h2>Another Article</h2>
        <p>This is a second article with enough text to pass the 100 character minimum threshold for the article integration. It should be extracted as a separate block.</p>
      </article>
      <article>short</article>
    `;

    const blocks = article.getBlocks();

    console.log(`\n--- article synthetic HTML ---`);
    console.log(`  article elements: ${document.querySelectorAll("article").length}`);
    console.log(`  blocks (>=100 chars, density>=0.5): ${blocks.length}`);

    printBlocks("Article Synthetic", blocks);

    expect(blocks.length).toBe(2);
    expect(blocks[0].text).toContain("Why Local LLMs Matter");
    expect(blocks[0].text).toContain("llama.cpp");
    expect(blocks[1].text).toContain("Another Article");
  });

  it("filters out link-heavy elements (low text density)", () => {
    // The article integration filters out elements where >50% of text is inside <a> tags.
    // Here the link text ("Link oneLink two...Link ten") is ~100 chars and the
    // paragraph is ~40 chars, so density < 0.5 and the block is filtered out.
    document.body.innerHTML = `
      <article>
        <a href="/p1">Link one with some text</a>
        <a href="/p2">Link two with some text</a>
        <a href="/p3">Link three with some text</a>
        <a href="/p4">Link four with some text</a>
        <a href="/p5">Link five with some text</a>
        <a href="/p6">Link six with some text</a>
        <a href="/p7">Link seven with some text</a>
        <a href="/p8">Link eight with some text</a>
        <a href="/p9">Link nine with some text</a>
        <a href="/p10">Link ten with some text</a>
        <p>Short paragraph.</p>
      </article>
    `;

    const blocks = article.getBlocks();
    console.log(`\n--- article link-heavy test ---`);
    console.log(`  blocks: ${blocks.length}`);
    printBlocks("Article Link-Heavy (should be empty)", blocks);
    expect(blocks.length).toBe(0);
  });

  it("falls back to <main> when no <article> elements exist", () => {
    document.body.innerHTML = `
      <main>
        <h1>Blog Post</h1>
        <p>This is a blog post inside a main element with no article tags. It should be extracted as a single block since it exceeds the minimum character threshold for the article integration fallback.</p>
      </main>
    `;

    const blocks = article.getBlocks();
    console.log(`\n--- article fallback to <main> ---`);
    console.log(`  blocks: ${blocks.length}`);
    printBlocks("Article Fallback (main)", blocks);
    expect(blocks.length).toBe(1);
    expect(blocks[0].text).toContain("Blog Post");
  });

  it("returns empty array for very short content", () => {
    document.body.innerHTML = `<main><p>short</p></main>`;
    const blocks = article.getBlocks();
    expect(blocks.length).toBe(0);
  });
});

import { Prediction, Block, toMarkdown } from "./utils.ts";
import { getSettings } from "./settings.ts";
import * as reddit from "./sites/reddit.ts";
import * as oldReddit from "./sites/old-reddit.ts";
import * as bsky from "./sites/bsky.ts";
import * as twitter from "./sites/twitter.ts";
import * as github from "./sites/github.ts";
import * as linkedin from "./sites/linkedin.ts";
import * as youtube from "./sites/youtube.ts";
import * as article from "./sites/article.ts";

declare const __DEV__: boolean;
const DEBUG = __DEV__;

const HIGHLIGHT_CLASS = "slop-highlight";

const SITES = [oldReddit, reddit, bsky, twitter, github, linkedin, youtube, article]; // first match wins

/** Lightweight way to check if text is English. Unfortunately the model handles non-English text poorly */
function isMostlyNonLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return false;
  const nonLatin = letters.filter((c) => !/\p{Script=Latin}/u.test(c));
  return nonLatin.length / letters.length > 0.2;
}

function predict(text: string): Promise<Prediction> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "predict", text }, (response) => {
      if (chrome.runtime.lastError) {
        console.error("[slop]", chrome.runtime.lastError.message);
        resolve({ label: "human", confidence: 0 });
        return;
      }
      if (DEBUG) console.log("[slop] response", response);
      resolve(response);
    });
  });
}

function showFloatingDiv(anchor: Element, label: string, confidence: number, elements: Element[] = []) {
  if (anchor.querySelector(".slop-popup")) return;
  const popup = document.createElement("span");
  popup.className = "slop-popup";

  const labelSpan = document.createElement("span");
  labelSpan.className = `slop-label slop-${label}`;
  labelSpan.textContent = label === "ai" ? "AI?" : "Human";

  const confidenceSpan = document.createElement("span");
  confidenceSpan.className = "slop-confidence";
  confidenceSpan.textContent = `${(confidence * 100).toFixed(1)}%`;

  const closeButton = document.createElement("button");
  closeButton.className = "slop-close";
  closeButton.setAttribute("aria-label", "Close");
  closeButton.textContent = "×";

  popup.append(labelSpan, confidenceSpan, closeButton);
  anchor.append(popup);
  closeButton.addEventListener("click", () => {
    popup.remove();
    for (const el of elements) el.classList.remove(HIGHLIGHT_CLASS);
  });
}

/** Wraps the current selection in a span, so the result popup has an anchor to append into. */
function wrapSelection(): Element | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const span = document.createElement("span");
  try {
    range.surroundContents(span);
    return span;
  } catch {
    return null;
  }
}

function getBlocks(): Block[] {
  const site = SITES.find((s) => s.matches());
  return site?.getBlocks() ?? [];
}

function showBlockResult(el: Element, label: string, confidence: number, highlight: boolean) {
  if (label !== "ai") return;
  if (highlight) el.classList.add(HIGHLIGHT_CLASS);
  showFloatingDiv(el, label, confidence, [el]);
}

const analyzed = new WeakSet<Element>();

async function analyzeNew() {
  const { highlight } = await getSettings();
  const blocks = getBlocks().filter(({ elements }) => elements.every((el) => !analyzed.has(el)));
  if (DEBUG) console.log("[slop] analyzeNew", blocks.length, "new blocks");
  for (const { text, elements } of blocks) {
    for (const el of elements) analyzed.add(el);
    if (isMostlyNonLatin(text)) continue;
    predict(text).then(({ label, confidence }) => {
      if (DEBUG) console.log("[slop] block result", label, confidence, text);
      for (const el of elements) showBlockResult(el, label, confidence, highlight);
    });
  }
}

function analyzeAll() {
  analyzeNew();
}

// Auto run on supported sites
if (reddit.matches() || bsky.matches() || twitter.matches() || github.matches() || linkedin.matches() || youtube.matches()) {
  getSettings().then(({ autoAnalyze }) => {
    if (!autoAnalyze) return;
    setTimeout(analyzeNew, 2000);

    let debounce: ReturnType<typeof setTimeout> | null = null;
    new MutationObserver(() => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(analyzeNew, 1000);
    }).observe(document.body, { childList: true, subtree: true });
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "ping") {
    sendResponse();
  } else if (msg.type === "analyze") {
    const sel = window.getSelection();
    if (DEBUG) console.log("[slop] analyze received, rangeCount:", sel?.rangeCount, "fallback text:", msg.text?.slice(0, 80));
    const hasSelection = !!sel?.rangeCount;
    const container = document.createElement("div");
    if (hasSelection) container.appendChild(sel.getRangeAt(0).cloneContents());
    const text = container.hasChildNodes() ? toMarkdown(container) : msg.text;
    if (DEBUG) console.log("[slop] analyze text:", text.slice(0, 80));
    predict(text).then(async ({ label, confidence }) => {
      if (DEBUG) console.log("[slop] analyze result", label, confidence);
      const wrapped = hasSelection ? wrapSelection() : null;
      if (wrapped) {
        if (label === "ai" && (await getSettings()).highlight) wrapped.classList.add(HIGHLIGHT_CLASS);
        showFloatingDiv(wrapped, label, confidence, [wrapped]);
      }
    });
  } else if (msg.type === "analyze-all") {
    analyzeAll();
  }
});

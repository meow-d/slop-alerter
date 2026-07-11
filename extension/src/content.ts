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

function showFloatingDiv(x: number, y: number, label: string, confidence: number, elements: Element[] = []) {
  const div = document.createElement("div");
  div.className = "slop-popup";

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

  div.append(labelSpan, confidenceSpan, closeButton);
  div.style.left = `${x}px`;
  div.style.top = `${y}px`;
  document.body.appendChild(div);
  closeButton.addEventListener("click", () => {
    div.remove();
    for (const el of elements) el.classList.remove(HIGHLIGHT_CLASS);
  });
}

function highlightSelection(): Element | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const span = document.createElement("span");
  span.className = HIGHLIGHT_CLASS;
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

function showBlockResult(el: Element, label: string, confidence: number) {
  if (label !== "ai") return;
  el.classList.add(HIGHLIGHT_CLASS);
  const rect = el.getBoundingClientRect();
  showFloatingDiv(rect.right + window.scrollX - 8, rect.top + window.scrollY, label, confidence, [el]);
}

const analyzed = new WeakSet<Element>();

function analyzeNew() {
  const blocks = getBlocks().filter(({ elements }) => elements.every((el) => !analyzed.has(el)));
  if (DEBUG) console.log("[slop] analyzeNew", blocks.length, "new blocks");
  for (const { text, elements } of blocks) {
    for (const el of elements) analyzed.add(el);
    if (isMostlyNonLatin(text)) continue;
    predict(text).then(({ label, confidence }) => {
      if (DEBUG) console.log("[slop] block result", label, confidence, text);
      for (const el of elements) showBlockResult(el, label, confidence);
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
    const rect = sel?.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    const container = document.createElement("div");
    if (sel?.rangeCount) container.appendChild(sel.getRangeAt(0).cloneContents());
    const text = container.hasChildNodes() ? toMarkdown(container) : msg.text;
    if (DEBUG) console.log("[slop] analyze text:", text.slice(0, 80), "rect:", rect);
    predict(text).then(({ label, confidence }) => {
      if (DEBUG) console.log("[slop] analyze result", label, confidence);
      const highlighted = label === "ai" ? highlightSelection() : null;
      if (rect) {
        showFloatingDiv(
          rect.left + window.scrollX,
          rect.bottom + window.scrollY,
          label,
          confidence,
          highlighted ? [highlighted] : [],
        );
      }
    });
  } else if (msg.type === "analyze-all") {
    analyzeAll();
  }
});

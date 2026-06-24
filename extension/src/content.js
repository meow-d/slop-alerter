/** Content script — worker lifecycle, floating div, highlighting. */

const HIGHLIGHT_CLASS = "slop-highlight";
let worker = null;
let ready = false;
let pending = new Map();
let nextId = 0;

function initWorker() {
  worker = new Worker(chrome.runtime.getURL("worker.js"), { type: "module" });
  worker.onmessage = (e) => {
    const { type, id, label, confidence, error } = e.data;
    if (type === "ready") {
      ready = true;
      console.log("[slop] model loaded");
    } else if (type === "result" && pending.has(id)) {
      pending.get(id)({ label, confidence });
      pending.delete(id);
    } else if (type === "error") {
      console.error("[slop]", error);
    }
  };
}

function predict(text) {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    worker.postMessage({ type: "predict", text, id });
  });
}

function showFloatingDiv(x, y, label, confidence) {
  const div = document.createElement("div");
  div.className = "slop-popup";
  div.innerHTML = `
    <span class="slop-label slop-${label}">${label === "ai" ? "AI-Generated" : "Human"}</span>
    <span class="slop-confidence">${(confidence * 100).toFixed(1)}%</span>
    <button class="slop-close" aria-label="Close">&times;</button>
  `;
  div.style.left = `${x}px`;
  div.style.top = `${y}px`;
  document.body.appendChild(div);
  const close = () => div.remove();
  div.querySelector(".slop-close").addEventListener("click", close);
  document.addEventListener("click", close, { once: true });
}

function highlightSelection() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  const span = document.createElement("span");
  span.className = HIGHLIGHT_CLASS;
  try {
    range.surroundContents(span);
  } catch {
    // range crosses element boundaries — skip
  }
}

/** Extract text blocks from the page (adjacent <p> tags combined). */
function extractTextBlocks() {
  const blocks = [];
  let current = [];
  for (const p of document.querySelectorAll("p, article, section, div")) {
    const text = p.textContent.trim();
    if (!text || text.length < 50) continue;
    if (current.length && current[current.length - 1].nextElementSibling === p) {
      current.push(p);
    } else {
      if (current.length) blocks.push(current);
      current = [p];
    }
  }
  if (current.length) blocks.push(current);
  return blocks;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!ready) return;
  if (msg.type === "analyze") {
    const sel = window.getSelection();
    const rect = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    predict(msg.text).then(({ label, confidence }) => {
      if (label === "ai") highlightSelection();
      if (rect) showFloatingDiv(rect.left + window.scrollX, rect.bottom + window.scrollY, label, confidence);
    });
  } else if (msg.type === "analyze-all") {
    const blocks = extractTextBlocks();
    let aiCount = 0;
    let done = 0;
    blocks.forEach((elements) => {
      const text = elements.map((e) => e.textContent).join("\n\n");
      predict(text).then(({ label }) => {
        if (label === "ai") {
          aiCount++;
          for (const el of elements) el.classList.add(HIGHLIGHT_CLASS);
        }
        done++;
        if (done === blocks.length) {
          showFloatingDiv(20, 20, "ai", aiCount / blocks.length);
          console.log(`[slop] ${aiCount}/${blocks.length} blocks flagged as AI`);
        }
      });
    });
  }
});

initWorker();

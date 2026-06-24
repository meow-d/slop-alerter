/** Content script — text extraction, highlighting, and auto-analyze. */

const HIGHLIGHT_CLASS = "slop-highlight";

function highlightRange(range) {
  const span = document.createElement("span");
  span.className = HIGHLIGHT_CLASS;
  try {
    range.surroundContents(span);
  } catch {
    // range crosses element boundaries — skip
  }
}

function getSelectionRange() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return null;
  return sel.getRangeAt(0);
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
  if (msg.type === "highlight") {
    const range = getSelectionRange();
    if (range && msg.label === "ai") highlightRange(range);
    sendResponse({ ok: true });
    return;
  }
  if (msg.type === "auto-analyze") {
    const blocks = extractTextBlocks();
    if (!blocks.length) {
      sendResponse({ blocks: 0 });
      return;
    }
    let analyzed = 0;
    let aiCount = 0;
    blocks.forEach((elements) => {
      const text = elements.map((e) => e.textContent).join("\n\n");
      chrome.runtime.sendMessage({ type: "auto-analyze", text }, (res) => {
        if (res && res.label === "ai") {
          aiCount++;
          for (const el of elements) el.classList.add(HIGHLIGHT_CLASS);
        }
        analyzed++;
        if (analyzed === blocks.length) sendResponse({ blocks: blocks.length, ai: aiCount });
      });
    });
    return true;
  }
});

declare const __DEV__: boolean;
const DEBUG = __DEV__;

const HIGHLIGHT_CLASS = "slop-highlight";

function toMarkdown(el: Element): string {
  function walk(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const e = node as Element;
    const tag = e.tagName.toLowerCase();
    const inner = Array.from(e.childNodes).map(walk).join("");
    switch (tag) {
      case "h1": return `# ${inner}\n`;
      case "h2": return `## ${inner}\n`;
      case "h3": return `### ${inner}\n`;
      case "h4": case "h5": case "h6": return `#### ${inner}\n`;
      case "strong": case "b": return `**${inner}**`;
      case "em": case "i": return `*${inner}*`;
      case "code": return `\`${inner}\``;
      case "pre": return `\`\`\`\n${inner}\n\`\`\`\n`;
      case "li": return `- ${inner}\n`;
      case "p": case "div": case "section": case "article": return `${inner}\n`;
      case "br": return "\n";
      case "script": case "style": return "";
      default: return inner;
    }
  }
  return walk(el).replace(/\n{3,}/g, "\n\n").trim();
}

type Prediction = { label: "ai" | "human"; confidence: number };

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

function showFloatingDiv(x: number, y: number, label: string, confidence: number) {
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
  div.querySelector(".slop-close")!.addEventListener("click", close);
  document.addEventListener("click", close, { once: true });
}

function highlightSelection() {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return;
  const range = sel.getRangeAt(0);
  const span = document.createElement("span");
  span.className = HIGHLIGHT_CLASS;
  try {
    range.surroundContents(span);
  } catch {
  }
}

function extractTextBlocks(): Element[][] {
  const blocks: Element[][] = [];
  let current: Element[] = [];
  for (const p of Array.from(document.querySelectorAll("p, article, section, div"))) {
    const text = p.textContent?.trim() ?? "";
    if (text.length < 50) continue;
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

chrome.runtime.onMessage.addListener((msg, _sender, _sendResponse) => {
  if (msg.type === "analyze") {
    if (DEBUG) console.log("[slop] analyze", msg.text.slice(0, 80));
    const sel = window.getSelection();
    const rect = sel?.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    predict(msg.text).then(({ label, confidence }) => {
      if (DEBUG) console.log("[slop] analyze result", label, confidence);
      if (label === "ai") highlightSelection();
      if (rect) showFloatingDiv(rect.left + window.scrollX, rect.bottom + window.scrollY, label, confidence);
    });
  } else if (msg.type === "analyze-all") {
    const blocks = extractTextBlocks();
    if (DEBUG) console.log("[slop] analyze-all", blocks.length, "blocks");
    if (!blocks.length) {
      console.log("[slop] no text blocks found on page");
      return;
    }
    let aiCount = 0;
    let done = 0;
    blocks.forEach((elements) => {
      const text = elements.map(toMarkdown).join("\n\n");
      predict(text).then(({ label }) => {
        if (label === "ai") {
          aiCount++;
          for (const el of elements) el.classList.add(HIGHLIGHT_CLASS);
        }
        done++;
        if (done === blocks.length) {
          if (DEBUG) console.log("[slop] analyze-all done", aiCount, "/", blocks.length, "AI");
          showFloatingDiv(20, 20, "ai", aiCount / blocks.length);
          console.log(`[slop] ${aiCount}/${blocks.length} blocks flagged as AI`);
        }
      });
    });
  }
});

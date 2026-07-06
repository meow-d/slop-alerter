export type Prediction = { label: "ai" | "human"; confidence: number };

export interface Block {
  text: string;
  elements: Element[];
}

export function toMarkdown(el: Element): string {
  function walk(node: Node, inPre: boolean): string {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      // preserve whitespace in <pre>
      return inPre ? text : text.replace(/\s+/g, " ");
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const e = node as Element;
    const tag = e.tagName.toLowerCase();
    const isPre = inPre || tag === "pre";

    // convert html table to markdown table
    if (tag === "table") {
      const rows = Array.from(e.querySelectorAll("tr"));
      const rowTexts = rows
        .map((tr) =>
          Array.from(tr.children)
            .filter((c) => {
              const t = c.tagName.toLowerCase();
              return t === "th" || t === "td";
            })
            .map((c) => walk(c, isPre).trim()),
        )
        .filter((r) => r.length > 0); // skip empty <tr></tr>
      if (rowTexts.length === 0) return "";
      const header = rowTexts[0];
      const numCols = header.length;

      const lines: string[] = [];
      lines.push("| " + header.join(" | ") + " |");
      lines.push("| " + header.map(() => "---").join(" | ") + " |");
      for (let i = 1; i < rowTexts.length; i++) {
        const row = rowTexts[i];
        while (row.length < numCols) row.push("");
        lines.push("| " + row.join(" | ") + " |");
      }
      return lines.join("\n") + "\n";
    }

    const inner = Array.from(e.childNodes).map((c) => walk(c, isPre)).join("");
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
      case "a": {
        const href = e.getAttribute("href");
        const label = inner.replace(/\s+/g, " ").trim();
        return href && label ? `[${label}](${href})` : label;
      }
      case "p": case "div": case "section": case "article": return `${inner}\n`;
      case "br": return "\n";
      case "hr": return "---\n";
      case "script": case "style": return "";
      default: return inner;
    }
  }

  return walk(el, false).trim();
}

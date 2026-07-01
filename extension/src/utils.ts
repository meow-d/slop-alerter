export type Prediction = { label: "ai" | "human"; confidence: number };

export interface Block {
  text: string;
  elements: Element[];
}

export function toMarkdown(el: Element): string {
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

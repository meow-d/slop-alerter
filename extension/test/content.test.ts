// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";

let onMessageCb: (msg: any, sender: any, sendResponse: any) => void;
let sendMessageCb: ((msg: any, cb: any) => void) | null = null;

globalThis.chrome = {
  runtime: {
    getURL: vi.fn((p: string) => `chrome-extension://test/${p}`),
    onMessage: { addListener: vi.fn((cb: any) => { onMessageCb = cb; }) },
    sendMessage: vi.fn((msg: any, cb: any) => { if (sendMessageCb) sendMessageCb(msg, cb); }),
    lastError: null,
  },
} as any;

await import("../src/content.ts");

describe("content script", () => {
  beforeEach(() => {
    (globalThis.chrome.runtime.sendMessage as ReturnType<typeof vi.fn>).mockClear();
    (globalThis.chrome.runtime as any).lastError = null;
    sendMessageCb = null;
  });

  it("sends predict to background on analyze and shows floating div", async () => {
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({
        getBoundingClientRect: () => ({ left: 100, bottom: 200 }),
        surroundContents: vi.fn(),
      }),
    })) as any;
    window.scrollX = 0;
    window.scrollY = 0;

    sendMessageCb = (msg, cb) => {
      if (msg.type === "predict") cb({ label: "ai", confidence: 0.95 });
    };

    onMessageCb({ type: "analyze", text: "some AI text" }, {}, vi.fn());

    expect(globalThis.chrome.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "predict", text: "some AI text" }),
      expect.any(Function),
    );

    await new Promise((r) => setTimeout(r, 0));

    const popup = document.querySelector(".slop-popup");
    expect(popup).toBeTruthy();
    expect(popup!.querySelector(".slop-ai")).toBeTruthy();
    expect(popup!.textContent).toContain("95.0%");
  });

  it("extracts text blocks on analyze-all, filters short text", async () => {
    const long = "Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris.";
    document.body.innerHTML = `
      <article>${long}</article>
      <article>${long}</article>
      <article>short</article>
    `;

    sendMessageCb = (msg, cb) => {
      if (msg.type === "predict") cb({ label: "ai", confidence: 0.9 });
    };

    onMessageCb({ type: "analyze-all" }, {}, vi.fn());

    const calls = (globalThis.chrome.runtime.sendMessage as ReturnType<typeof vi.fn>).mock.calls.filter(
      (c: any[]) => c[0].type === "predict",
    );
    expect(calls.length).toBe(2);
  });
});

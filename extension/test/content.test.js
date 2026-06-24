// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";

let onMessageCb;
const mockWorker = {
  postMessage: vi.fn(),
  onmessage: null,
};

globalThis.chrome = {
  runtime: {
    getURL: vi.fn((p) => `chrome-extension://test/${p}`),
    onMessage: { addListener: vi.fn((cb) => { onMessageCb = cb; }) },
  },
};
globalThis.Worker = vi.fn(function () { return mockWorker; });

await import("../src/content.js");

describe("content script", () => {
  it("creates worker on load", () => {
    expect(globalThis.Worker).toHaveBeenCalledWith(
      "chrome-extension://test/worker.js",
      { type: "module" },
    );
  });

  it("ignores messages before worker is ready", () => {
    const sendResponse = vi.fn();
    onMessageCb({ type: "analyze", text: "test" }, {}, sendResponse);
    expect(mockWorker.postMessage).not.toHaveBeenCalled();
  });

  describe("after model ready", () => {
    beforeEach(() => {
      mockWorker.postMessage.mockClear();
      mockWorker.onmessage({ data: { type: "ready" } });
    });

    it("sends predict to worker on analyze and shows floating div", async () => {
      window.getSelection = vi.fn(() => ({
        rangeCount: 1,
        getRangeAt: () => ({
          getBoundingClientRect: () => ({ left: 100, bottom: 200 }),
          surroundContents: vi.fn(),
        }),
      }));
      window.scrollX = 0;
      window.scrollY = 0;

      onMessageCb({ type: "analyze", text: "some AI text" }, {}, vi.fn());

      expect(mockWorker.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({ type: "predict", text: "some AI text" }),
      );

      const msg = mockWorker.postMessage.mock.calls[0][0];
      mockWorker.onmessage({ data: { type: "result", id: msg.id, label: "ai", confidence: 0.95 } });

      await new Promise((r) => setTimeout(r, 0));

      const popup = document.querySelector(".slop-popup");
      expect(popup).toBeTruthy();
      expect(popup.querySelector(".slop-ai")).toBeTruthy();
      expect(popup.textContent).toContain("95.0%");
    });

    it("extracts text blocks on analyze-all, filters short text", () => {
      document.body.innerHTML = `
        <p>First paragraph with enough text to pass the length filter check.</p>
        <br>
        <p>Second paragraph also with enough text to pass the filter.</p>
        <p>short</p>
      `;

      mockWorker.postMessage.mockImplementation((msg) => {
        if (msg.type === "predict") {
          mockWorker.onmessage({
            data: { type: "result", id: msg.id, label: "ai", confidence: 0.9 },
          });
        }
      });

      onMessageCb({ type: "analyze-all" }, {}, vi.fn());

      const calls = mockWorker.postMessage.mock.calls.filter((c) => c[0].type === "predict");
      // 2 blocks: p1 (separated by <br> from p2), p2+p3 (adjacent, but p3 too short so just p2)
      expect(calls.length).toBe(2);
    });
  });
});

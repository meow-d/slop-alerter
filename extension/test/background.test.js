// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

let onInstalledCb;
let onClickedCb;
let onMessageCb;
const mockCreate = vi.fn();
const mockTabsSendMessage = vi.fn();
const mockWorker = {
  postMessage: vi.fn(),
  onmessage: null,
};

globalThis.Worker = vi.fn(function () { return mockWorker; });

globalThis.chrome = {
  runtime: {
    onInstalled: { addListener: vi.fn((cb) => { onInstalledCb = cb; }) },
    onMessage: { addListener: vi.fn((cb) => { onMessageCb = cb; }) },
    getURL: vi.fn((p) => `chrome-extension://test/${p}`),
  },
  contextMenus: {
    create: mockCreate,
    onClicked: { addListener: vi.fn((cb) => { onClickedCb = cb; }) },
  },
  tabs: { sendMessage: mockTabsSendMessage },
};

await import("../src/background.js");

describe("background", () => {
  beforeEach(() => {
    mockWorker.postMessage.mockClear();
  });

  it("creates context menu items on install", () => {
    onInstalledCb();
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "analyze-slop", contexts: ["selection"] }),
    );
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "analyze-all", contexts: ["page"] }),
    );
  });

  it("creates worker on install", () => {
    expect(globalThis.Worker).toHaveBeenCalledWith(
      "chrome-extension://test/worker.js",
      { type: "module" },
    );
  });

  it("sends analyze message on selection click", () => {
    onClickedCb({ menuItemId: "analyze-slop", selectionText: "test text" }, { id: 1 });
    expect(mockTabsSendMessage).toHaveBeenCalledWith(1, { type: "analyze", text: "test text" });
  });

  it("sends analyze-all message on page click", () => {
    mockTabsSendMessage.mockClear();
    onClickedCb({ menuItemId: "analyze-all" }, { id: 2 });
    expect(mockTabsSendMessage).toHaveBeenCalledWith(2, { type: "analyze-all" });
  });

  describe("after model ready", () => {
    beforeEach(() => {
      mockWorker.onmessage({ data: { type: "ready" } });
    });

    it("forwards predict requests from content scripts to worker", async () => {
      mockWorker.postMessage.mockImplementation((msg) => {
        if (msg.type === "predict") {
          mockWorker.onmessage({
            data: { type: "result", id: msg.id, label: "ai", confidence: 0.9 },
          });
        }
      });

      const sendResponse = vi.fn();
      onMessageCb({ type: "predict", text: "some text" }, {}, sendResponse);

      expect(mockWorker.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({ type: "predict", text: "some text" }),
      );

      await new Promise((r) => setTimeout(r, 0));
      expect(sendResponse).toHaveBeenCalledWith({ label: "ai", confidence: 0.9 });
    });
  });
});

// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

let onInstalledCb;
let onClickedCb;
let onMessageCb;
const mockCreate = vi.fn();
const mockTabsSendMessage = vi.fn(() => Promise.resolve());

const mockPredict = vi.fn(() => ({
  size: () => 2,
  get: (i) => [{ second: "__label__ai", first: 0.9 }, { second: "__label__human", first: 0.1 }][i],
}));
const mockLoadModel = vi.fn(async () => ({ predict: mockPredict }));

vi.mock("fasttext.wasm.js/dist/main/common.mjs", () => ({
  getFastTextClass: vi.fn(async () => class { loadModel = mockLoadModel; }),
  getFastTextModule: vi.fn(async () => ({})),
}));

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
    mockPredict.mockClear();
    mockTabsSendMessage.mockClear();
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

  it("sends analyze message on selection click", () => {
    onClickedCb({ menuItemId: "analyze-slop", selectionText: "test text" }, { id: 1 });
    expect(mockTabsSendMessage).toHaveBeenCalledWith(1, { type: "analyze", text: "test text" });
  });

  it("sends analyze-all message on page click", () => {
    mockTabsSendMessage.mockClear();
    onClickedCb({ menuItemId: "analyze-all" }, { id: 2 });
    expect(mockTabsSendMessage).toHaveBeenCalledWith(2, { type: "analyze-all" });
  });

  it("swallows sendMessage errors gracefully", () => {
    mockTabsSendMessage.mockRejectedValueOnce(new Error("receiving end does not exist"));
    onClickedCb({ menuItemId: "analyze-all" }, { id: 99 });
    expect(mockTabsSendMessage).toHaveBeenCalled();
  });

  describe("after model ready", () => {
    beforeEach(async () => {
      await onInstalledCb();
    });

    it("forwards predict requests from content scripts", async () => {
      const sendResponse = vi.fn();
      onMessageCb({ type: "predict", text: "some text" }, {}, sendResponse);

      await new Promise((r) => setTimeout(r, 10));
      expect(mockPredict).toHaveBeenCalledWith("some text", 2, 0);
      expect(sendResponse).toHaveBeenCalledWith(
        expect.objectContaining({ label: "ai", confidence: 0.9 }),
      );
    });
  });
});

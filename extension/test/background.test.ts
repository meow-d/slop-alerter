// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

let onInstalledCb: () => void;
let onClickedCb: (info: any, tab: any) => void;
let onMessageCb: (msg: any, sender: any, sendResponse: any) => void;
const mockCreate = vi.fn();
const mockTabsSendMessage = vi.fn(() => Promise.resolve());

const mockPredict = vi.fn(() => ({
  size: () => 2,
  get: (i: number) => [[0.9, "__label__ai"], [0.1, "__label__human"]][i] as [number, string],
}));
const mockLoadModel = vi.fn(async () => ({ predict: mockPredict }));

vi.mock("fasttext.wasm.js/common", () => ({
  getFastTextClass: vi.fn(async () => class { loadModel = mockLoadModel; }),
  getFastTextModule: vi.fn(async () => ({})),
}));

globalThis.chrome = {
  runtime: {
    onInstalled: { addListener: vi.fn((cb: any) => { onInstalledCb = cb; }) },
    onMessage: { addListener: vi.fn((cb: any) => { onMessageCb = cb; }) },
    getURL: vi.fn((p: string) => `chrome-extension://test/${p}`),
  },
  contextMenus: {
    create: mockCreate,
    onClicked: { addListener: vi.fn((cb: any) => { onClickedCb = cb; }) },
  },
  tabs: { sendMessage: mockTabsSendMessage },
} as any;

await import("../src/background.ts");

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

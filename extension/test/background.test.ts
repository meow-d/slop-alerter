// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

let onInstalledCb: () => void;
let onClickedCb: (info: any, tab: any) => void;
const mockCreate = vi.fn();
const mockTabsSendMessage = vi.fn(() => Promise.resolve());
const mockGetContexts = vi.fn(async () => []);
const mockCreateDocument = vi.fn(async () => {});

globalThis.chrome = {
  runtime: {
    onInstalled: { addListener: vi.fn((cb: any) => { onInstalledCb = cb; }) },
    getContexts: mockGetContexts,
    ContextType: { OFFSCREEN_DOCUMENT: "OFFSCREEN_DOCUMENT" },
  },
  offscreen: {
    createDocument: mockCreateDocument,
    Reason: { WORKERS: "WORKERS" },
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
    mockTabsSendMessage.mockClear();
  });

  it("creates the offscreen document on startup", async () => {
    await new Promise((r) => setTimeout(r, 0));
    expect(mockCreateDocument).toHaveBeenCalledWith(
      expect.objectContaining({ url: "offscreen.html", reasons: ["WORKERS"] }),
    );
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
});

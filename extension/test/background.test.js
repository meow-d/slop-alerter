// @vitest-environment node
import { describe, it, expect, vi } from "vitest";

let onInstalledCb;
let onClickedCb;
const mockCreate = vi.fn();
const mockTabsSendMessage = vi.fn();

globalThis.chrome = {
  runtime: {
    onInstalled: { addListener: vi.fn((cb) => { onInstalledCb = cb; }) },
  },
  contextMenus: {
    create: mockCreate,
    onClicked: { addListener: vi.fn((cb) => { onClickedCb = cb; }) },
  },
  tabs: { sendMessage: mockTabsSendMessage },
};

await import("../src/background.js");

describe("background", () => {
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
});

// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

let onMessageCb: (msg: any, sender: any, sendResponse: any) => void;

const mockClassifier = vi.fn(async () => [
  { label: "ai", score: 0.9 },
  { label: "human", score: 0.1 },
]);
const mockPipeline = vi.fn(async () => mockClassifier);

vi.mock("@huggingface/transformers", () => ({
  pipeline: mockPipeline,
  env: { backends: { onnx: { wasm: {} } } },
}));

globalThis.chrome = {
  runtime: {
    onMessage: { addListener: vi.fn((cb: any) => { onMessageCb = cb; }) },
    getURL: vi.fn((p: string) => `chrome-extension://test/${p}`),
  },
} as any;

await import("../src/offscreen.ts");

describe("offscreen", () => {
  beforeEach(() => {
    mockClassifier.mockClear();
  });

  it("forwards predict requests from content scripts", async () => {
    const sendResponse = vi.fn();
    onMessageCb({ type: "predict", text: "some text" }, {}, sendResponse);

    await new Promise((r) => setTimeout(r, 10));
    expect(mockClassifier).toHaveBeenCalledWith("some text", { top_k: 2 });
    expect(sendResponse).toHaveBeenCalledWith(
      expect.objectContaining({ label: "ai", confidence: 0.9 }),
    );
  });

  it("ignores non-predict messages", () => {
    const sendResponse = vi.fn();
    const result = onMessageCb({ type: "other" }, {}, sendResponse);
    expect(result).toBeUndefined();
    expect(sendResponse).not.toHaveBeenCalled();
  });
});

import { getSettings } from "./settings.ts";

const autoAnalyzeInput = document.querySelector<HTMLInputElement>("#auto-analyze")!;
const highlightInput = document.querySelector<HTMLInputElement>("#highlight")!;
const thresholdInput = document.querySelector<HTMLInputElement>("#threshold")!;
const thresholdValue = document.querySelector<HTMLElement>("#threshold-value")!;

getSettings().then(({ autoAnalyze, highlight, threshold }) => {
  autoAnalyzeInput.checked = autoAnalyze;
  highlightInput.checked = highlight;
  thresholdInput.value = String(threshold);
  thresholdValue.textContent = threshold.toFixed(2);
});

autoAnalyzeInput.addEventListener("change", () => {
  chrome.storage.local.set({ autoAnalyze: autoAnalyzeInput.checked });
});

highlightInput.addEventListener("change", () => {
  chrome.storage.local.set({ highlight: highlightInput.checked });
});

thresholdInput.addEventListener("input", () => {
  const threshold = Number(thresholdInput.value);
  thresholdValue.textContent = threshold.toFixed(2);
  chrome.storage.local.set({ threshold });
});

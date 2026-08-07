export const DEFAULT_SETTINGS = {
  autoAnalyze: true,
  highlight: false,
  threshold: 0.75,
};

export type Settings = typeof DEFAULT_SETTINGS;

export function getSettings(): Promise<Settings> {
  return chrome.storage.local.get(DEFAULT_SETTINGS) as Promise<Settings>;
}

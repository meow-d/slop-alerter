/** Background service worker — just context menu routing. */

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "analyze-slop",
    title: "Analyze for AI slop",
    contexts: ["selection"],
  });
  chrome.contextMenus.create({
    id: "analyze-all",
    title: "Analyze all text on page",
    contexts: ["page"],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "analyze-slop") {
    chrome.tabs.sendMessage(tab.id, { type: "analyze", text: info.selectionText });
  } else if (info.menuItemId === "analyze-all") {
    chrome.tabs.sendMessage(tab.id, { type: "analyze-all" });
  }
});

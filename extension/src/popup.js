const el = document.getElementById("result");
const btn = document.getElementById("auto");

chrome.storage.session.get("lastResult", ({ lastResult }) => {
  if (!lastResult) return;
  const { label, confidence, text } = lastResult;
  el.className = "";
  el.innerHTML = `
    <div class="label ${label}">${label === "ai" ? "AI-Generated" : "Human"}</div>
    <div class="confidence">${(confidence * 100).toFixed(1)}% confidence</div>
    <div class="text">${text.slice(0, 200)}${text.length > 200 ? "…" : ""}</div>
  `;
  btn.hidden = false;
});

btn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { type: "auto-analyze" }, (res) => {
    if (res) el.innerHTML += `<div>Analyzed ${res.blocks} blocks</div>`;
  });
});

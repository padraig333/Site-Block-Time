function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

const lockLine = document.getElementById("lock-line");
const countLine = document.getElementById("count-line");
const blockBtn = document.getElementById("block-current");
const message = document.getElementById("message");

function render(state) {
  const now = Date.now();
  if (state.lock && now < state.lock.until) {
    lockLine.textContent = `🔒 Locked until ${new Date(state.lock.until).toLocaleString()}`;
  } else {
    lockLine.textContent = "No active lock.";
  }
  const n = state.blockedSites.length;
  countLine.textContent = `${n} site${n === 1 ? "" : "s"} blocked.`;
}

async function init() {
  const res = await send({ action: "getState" });
  if (res && res.ok) render(res.state);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = null;
  try {
    const u = new URL(tab.url);
    if (u.protocol === "https:" || u.protocol === "http:") {
      host = u.hostname.replace(/^www\./, "");
    }
  } catch {
    // not a normal web page (chrome://, etc.)
  }
  if (host && res && res.ok && !res.state.blockedSites.includes(host)) {
    blockBtn.textContent = `Block ${host}`;
    blockBtn.classList.remove("hidden");
    blockBtn.addEventListener("click", async () => {
      const r = await send({ action: "addSites", sites: [host] });
      if (r.ok) {
        render(r.state);
        blockBtn.classList.add("hidden");
        message.textContent = `${host} blocked.`;
        message.classList.remove("hidden");
      } else {
        message.textContent = r.error;
        message.classList.add("error");
        message.classList.remove("hidden");
      }
    });
  }
}

document.getElementById("open-options").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

init();

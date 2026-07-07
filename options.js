const DAY_MS = 24 * 60 * 60 * 1000;

const els = {
  permBanner: document.getElementById("perm-banner"),
  grantPerms: document.getElementById("grant-perms"),
  banner: document.getElementById("lock-banner"),
  addForm: document.getElementById("add-form"),
  siteInput: document.getElementById("site-input"),
  siteList: document.getElementById("site-list"),
  redirectForm: document.getElementById("redirect-form"),
  redirectInput: document.getElementById("redirect-input"),
  lockForm: document.getElementById("lock-form"),
  lockAmount: document.getElementById("lock-amount"),
  lockUnit: document.getElementById("lock-unit"),
  lockButton: document.getElementById("lock-button"),
  lockStatus: document.getElementById("lock-status"),
  message: document.getElementById("message"),
};

function send(msg) {
  return new Promise((resolve) => chrome.runtime.sendMessage(msg, resolve));
}

function fmt(ts) {
  return new Date(ts).toLocaleString();
}

function showMessage(text, isError) {
  els.message.textContent = text;
  els.message.classList.toggle("error", !!isError);
  els.message.classList.remove("hidden");
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => els.message.classList.add("hidden"), 6000);
}

function render(state) {
  const now = Date.now();
  const locked = state.lock && now < state.lock.until;
  const resetAt = state.lock
    ? Math.max(state.lock.until, state.lock.setAt + DAY_MS)
    : 0;

  // Banner
  if (locked) {
    els.banner.textContent =
      `🔒 Locked until ${fmt(state.lock.until)}. Sites cannot be removed. ` +
      `The lock can only be extended.`;
    els.banner.classList.remove("hidden");
  } else {
    els.banner.classList.add("hidden");
  }

  // Site list
  els.siteList.textContent = "";
  for (const domain of state.blockedSites) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = domain;
    li.appendChild(span);
    const btn = document.createElement("button");
    btn.textContent = "Remove";
    btn.disabled = locked;
    btn.title = locked ? "Locked — cannot remove until the lock expires" : "";
    btn.addEventListener("click", async () => {
      const res = await send({ action: "removeSite", site: domain });
      if (!res.ok) showMessage(res.error, true);
      else render(res.state);
    });
    li.appendChild(btn);
    els.siteList.appendChild(li);
  }
  if (state.blockedSites.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No sites blocked yet.";
    els.siteList.appendChild(li);
  }

  // Redirect
  els.redirectInput.value = state.redirectUrl || "";

  // Lock status
  if (locked) {
    els.lockButton.textContent = "Extend lock";
    els.lockStatus.textContent =
      `Active until ${fmt(state.lock.until)}. A replacement lock is allowed after ${fmt(resetAt)}.`;
  } else if (state.lock && now < resetAt) {
    els.lockButton.textContent = "Lock";
    els.lockButton.disabled = true;
    els.lockStatus.textContent =
      `Lock expired, but a new one cannot be set until ${fmt(resetAt)} (24h minimum between locks).`;
    return;
  } else {
    els.lockButton.textContent = "Lock";
    els.lockStatus.textContent = "No active lock.";
  }
  els.lockButton.disabled = false;
}

async function refresh() {
  const res = await send({ action: "getState" });
  if (res && res.ok) render(res.state);
}

// Firefox (MV3) does not grant host permissions at install time — without
// them the redirect rules never match. Chrome grants them at install, so
// this banner only ever shows on Firefox.
async function checkHostPermission() {
  try {
    const granted = await chrome.permissions.contains({ origins: ["<all_urls>"] });
    els.permBanner.classList.toggle("hidden", granted);
  } catch {
    els.permBanner.classList.add("hidden");
  }
}

els.grantPerms.addEventListener("click", async () => {
  try {
    const granted = await chrome.permissions.request({ origins: ["<all_urls>"] });
    if (granted) {
      els.permBanner.classList.add("hidden");
      showMessage("Access granted — blocking is now active.");
    }
  } catch (err) {
    showMessage(err.message, true);
  }
});

els.addForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const value = els.siteInput.value.trim();
  if (!value) return;
  const res = await send({ action: "addSites", sites: value.split(/[\s,]+/) });
  if (!res.ok) {
    showMessage(res.error, true);
  } else {
    els.siteInput.value = "";
    render(res.state);
  }
});

els.redirectForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await send({ action: "setRedirect", url: els.redirectInput.value });
  if (!res.ok) showMessage(res.error, true);
  else {
    showMessage("Redirect saved.");
    render(res.state);
  }
});

els.lockForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const amount = Number(els.lockAmount.value);
  const unit = Number(els.lockUnit.value);
  const durationMs = amount * unit;
  const until = new Date(Date.now() + durationMs);
  const confirmed = confirm(
    `Lock blocking until ${until.toLocaleString()}?\n\n` +
    "While locked you CANNOT remove sites or turn blocking off, " +
    "and the lock cannot be reset for at least 24 hours."
  );
  if (!confirmed) return;
  const res = await send({ action: "setLock", durationMs });
  if (!res.ok) showMessage(res.error, true);
  else {
    showMessage("Lock set.");
    render(res.state);
  }
});

refresh();
checkHostPermission();
setInterval(refresh, 30 * 1000);

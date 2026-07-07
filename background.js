// Site Block Time — background service worker.
// All state mutations go through this worker so the lock rules are
// enforced in one place. Storage schema (chrome.storage.local):
//   blockedSites: string[]        normalized domains, e.g. "facebook.com"
//   redirectUrl:  string          user's redirect target ("" = bundled page)
//   lock:         { until, setAt } | null   timestamps in ms

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_LOCK_MS = 60 * 1000;

async function getState() {
  const { blockedSites = [], redirectUrl = "", lock = null } =
    await chrome.storage.local.get(["blockedSites", "redirectUrl", "lock"]);
  return { blockedSites, redirectUrl, lock };
}

function isLocked(lock, now = Date.now()) {
  return !!lock && now < lock.until;
}

// The lock cannot be reset (replaced or cleared) until 24h after it was set,
// and never while it is still active.
function nextResetAllowedAt(lock) {
  if (!lock) return 0;
  return Math.max(lock.until, lock.setAt + DAY_MS);
}

function normalizeDomain(input) {
  let s = String(input || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("://")) {
    try {
      s = new URL(s).hostname;
    } catch {
      return null;
    }
  }
  s = s.replace(/^www\./, "").replace(/[/?#].*$/, "");
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s)) {
    return null;
  }
  return s;
}

function domainIsBlocked(hostname, blockedSites) {
  return blockedSites.some((d) => hostname === d || hostname.endsWith("." + d));
}

function resolveRedirectTarget(redirectUrl, blockedSites) {
  try {
    const u = new URL(redirectUrl);
    const host = u.hostname.replace(/^www\./, "");
    // Redirecting to a blocked site would just loop; fall back to the
    // bundled page in that case.
    if ((u.protocol === "https:" || u.protocol === "http:") &&
        !domainIsBlocked(host, blockedSites)) {
      return redirectUrl;
    }
  } catch {
    // fall through to bundled page
  }
  return chrome.runtime.getURL("blocked.html");
}

async function syncRules() {
  const { blockedSites, redirectUrl } = await getState();
  const target = resolveRedirectTarget(redirectUrl, blockedSites);
  const addRules = blockedSites.map((domain, i) => ({
    id: i + 1,
    priority: 1,
    action: { type: "redirect", redirect: { url: target } },
    condition: {
      urlFilter: `||${domain}^`,
      resourceTypes: ["main_frame"],
    },
  }));
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((r) => r.id),
    addRules,
  });
}

function fmt(ts) {
  return new Date(ts).toLocaleString();
}

const handlers = {
  async getState() {
    return await getState();
  },

  // Adding sites is always allowed — it only strengthens the block.
  async addSites({ sites }) {
    const state = await getState();
    const domains = (Array.isArray(sites) ? sites : [sites])
      .map(normalizeDomain)
      .filter(Boolean);
    if (domains.length === 0) {
      throw new Error("No valid domain given. Use a form like example.com.");
    }
    const merged = [...new Set([...state.blockedSites, ...domains])];
    await chrome.storage.local.set({ blockedSites: merged });
    await syncRules();
    return await getState();
  },

  async removeSite({ site }) {
    const state = await getState();
    if (isLocked(state.lock)) {
      throw new Error(`Locked: sites cannot be removed until ${fmt(state.lock.until)}.`);
    }
    const domain = normalizeDomain(site);
    await chrome.storage.local.set({
      blockedSites: state.blockedSites.filter((d) => d !== domain),
    });
    await syncRules();
    return await getState();
  },

  async setRedirect({ url }) {
    const trimmed = String(url || "").trim();
    if (trimmed !== "") {
      let parsed;
      try {
        parsed = new URL(trimmed);
      } catch {
        throw new Error("Redirect must be a full URL, e.g. https://example.com.");
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new Error("Redirect URL must use http or https.");
      }
      const state = await getState();
      if (domainIsBlocked(parsed.hostname.replace(/^www\./, ""), state.blockedSites)) {
        throw new Error("Redirect target cannot be a blocked site.");
      }
    }
    await chrome.storage.local.set({ redirectUrl: trimmed });
    await syncRules();
    return await getState();
  },

  // Lock rules:
  //  - While a lock is active, the only allowed change is extending it.
  //  - A lock cannot be replaced or reset until 24h after it was set
  //    (and never before it expires), even if the lock itself was shorter.
  async setLock({ durationMs }) {
    const now = Date.now();
    const ms = Number(durationMs);
    if (!Number.isFinite(ms) || ms < MIN_LOCK_MS) {
      throw new Error("Lock duration must be at least 1 minute.");
    }
    const state = await getState();
    const until = now + ms;

    if (isLocked(state.lock, now)) {
      if (until <= state.lock.until) {
        throw new Error(
          `A lock is already active until ${fmt(state.lock.until)}. ` +
          "It can only be extended, never shortened."
        );
      }
      // Extending restarts the 24h reset window too.
      await chrome.storage.local.set({ lock: { until, setAt: now } });
      return await getState();
    }

    const allowedAt = nextResetAllowedAt(state.lock);
    if (now < allowedAt) {
      throw new Error(`A new lock can be set after ${fmt(allowedAt)} (24h minimum between locks).`);
    }
    if (state.blockedSites.length === 0) {
      throw new Error("Add at least one site to block before locking.");
    }
    await chrome.storage.local.set({ lock: { until, setAt: now } });
    return await getState();
  },
};

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const handler = handlers[msg && msg.action];
  if (!handler) {
    sendResponse({ ok: false, error: `Unknown action: ${msg && msg.action}` });
    return false;
  }
  handler(msg)
    .then((state) => sendResponse({ ok: true, state }))
    .catch((err) => sendResponse({ ok: false, error: err.message }));
  return true; // keep the message channel open for the async response
});

// Keep DNR rules in sync with storage even if storage changes outside the
// message handlers (e.g. sync restore).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.blockedSites || changes.redirectUrl)) {
    syncRules();
  }
});

chrome.runtime.onInstalled.addListener(syncRules);
chrome.runtime.onStartup.addListener(syncRules);

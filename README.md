# Site Block Time

A Chrome extension (Manifest V3) that blocks sites you choose and redirects
them to a page of your choice — with a **commitment lock** you can't undo
early.

## Features

- **Block sites by domain.** Add `facebook.com` (or paste a full URL) and the
  whole domain, including subdomains, is blocked.
- **Redirect instead of a dead end.** Blocked navigation is redirected to a
  URL you pick (e.g. your to-do app). If you don't set one — or the target is
  itself blocked — a bundled "This site is blocked" page is shown.
- **Commitment lock.** Set a lock for any duration (minutes to days). While
  the lock is active:
  - blocked sites **cannot be removed**;
  - blocking **cannot be turned off**;
  - the lock can only be **extended**, never shortened or cancelled.
- **24-hour reset rule.** Once a lock is set, it cannot be replaced or reset
  for at least 24 hours — even if the lock itself was shorter. Extending the
  lock restarts the 24-hour window.

Adding sites and extending the lock are always allowed, since they only
strengthen the commitment.

## Install (developer mode)

1. Open `chrome://extensions` in Chrome (or any Chromium browser).
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.

## Use

1. Click the extension icon → **Open settings** (or right-click → Options).
2. Add the domains you want to block.
3. Optionally set a redirect URL.
4. Set a lock duration and click **Lock**. Confirm — there is no undo.

The popup also offers a one-click **Block this site** button for the current
tab.

## How it works

- Blocking uses `chrome.declarativeNetRequest` dynamic redirect rules on
  main-frame navigation, so requests are redirected by the browser itself.
- All state changes go through the background service worker
  (`background.js`), which is the single place the lock rules are enforced.
  The UI pages never write settings directly.

## Honest limitations

This is a commitment aid, not a security boundary. A determined user can
still uninstall the extension or use another browser/profile. For enforcement
you can't undo at all, pair it with OS-level parental controls or a managed
browser policy (`ExtensionInstallForcelist` + `ExtensionSettings`) that
prevents uninstalling the extension.

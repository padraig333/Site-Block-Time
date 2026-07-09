# Site Block Time

A browser extension (Manifest V3, Chrome 121+ and Firefox 140+) that blocks
sites you choose and redirects them to a page of your choice — with a
**commitment lock** you can't undo early.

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

### Chrome / Edge / Chromium (121+)

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.

### Firefox (140+, Android 142+)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `manifest.json` in this folder.
3. **Grant site access** — Firefox does not grant MV3 host permissions
   automatically, so blocking is inactive until you do. Open the extension's
   settings page and click **Grant access** in the banner (or enable
   "Access your data for all websites" under the add-on's Permissions tab).

Temporary add-ons are removed when Firefox restarts. For a permanent install,
sign the extension via [addons.mozilla.org](https://addons.mozilla.org)
(self-distribution/unlisted is fine) and install the signed `.xpi`.

## Lint & package

```sh
npx web-ext lint    # AMO linter: 0 errors
npx web-ext build   # produces web-ext-artifacts/*.zip for submission
```

The linter reports one expected warning — `background.service_worker` is
ignored by Firefox. That key is there for Chrome; Firefox uses
`background.scripts` from the same manifest.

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
you can't undo at all, pair it with a managed browser policy that
force-installs the extension so it cannot be removed or disabled:
`ExtensionInstallForcelist` for Chrome and the equivalent `ExtensionSettings`
policy for Firefox. Ready-to-use policy templates and step-by-step
instructions for Chrome, Firefox, Linux, macOS, and Windows are in
[`policy/`](policy/README.md).

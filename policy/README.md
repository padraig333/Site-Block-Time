# Managed policy: make the extension uninstallable

The extension's lock stops you from unblocking sites early, but nothing in a
browser can stop you from uninstalling the extension itself. That takes an
enterprise/managed policy, which is enforced by the browser outside the
extension. This folder contains ready-to-edit templates for Chrome and
Firefox.

With `installation_mode: "force_installed"`, the browser installs the
extension automatically, the user cannot remove or disable it, and (on
Chrome) it cannot be turned off in incognito either unless allowed.

> Setting these policies requires admin rights on the machine. That is the
> point: if the same person can freely edit machine-level policy, they can
> also undo it. For real self-control setups, have someone else hold the
> admin password, or set the policy and then downgrade your own account to
> non-admin.

## Chrome / Chromium / Edge

Chrome only force-installs extensions that have an update source:

- **Chrome Web Store (recommended):** publish the extension (an unlisted
  listing is fine), note its 32-character ID, and use
  `https://clients2.google.com/service/update2/crx` as the update URL —
  that's what the template assumes.
- **Self-hosted:** pack a `.crx`, host it plus an [update manifest XML](https://developer.chrome.com/docs/extensions/how-to/distribute/host-on-linux),
  and use the XML's URL as the update URL. Note: on Windows, non-Web-Store
  force-install only works on Active Directory–joined or MDM-managed
  machines.

Edit `chrome/site-block-time.json` and replace both occurrences of
`EXTENSION_ID` with the real ID.

### Linux

```sh
sudo mkdir -p /etc/opt/chrome/policies/managed
sudo cp chrome/site-block-time.json /etc/opt/chrome/policies/managed/
```

For Chromium use `/etc/chromium/policies/managed/`; for Edge,
`/etc/opt/edge/policies/managed/`.

### Windows

Set registry values under
`HKLM\Software\Policies\Google\Chrome\ExtensionInstallForcelist`:

```
reg add "HKLM\Software\Policies\Google\Chrome\ExtensionInstallForcelist" ^
  /v 1 /t REG_SZ /d "EXTENSION_ID;https://clients2.google.com/service/update2/crx"
```

Or apply the equivalent Group Policy (Administrative Templates → Google →
Google Chrome → Extensions → "Configure the list of force-installed apps and
extensions").

### macOS

Chrome on macOS reads managed policies from a configuration profile (MDM) or
`/Library/Managed Preferences/com.google.Chrome.plist`. The simplest local
route is a profile that sets `ExtensionInstallForcelist` to an array with the
same `id;update_url` string as above.

### Verify

Open `chrome://policy`, click **Reload policies**, and confirm
`ExtensionInstallForcelist` is listed. The extension now shows
"Installed by your administrator" and has no Remove button.

## Firefox

Firefox uses a `policies.json` file with `ExtensionSettings` (Firefox has no
policy literally named ExtensionInstallForcelist — this is its equivalent).
Requirements:

- The XPI must be **signed** (submit to addons.mozilla.org; choose
  self-distribution/unlisted if you don't want it public). Release Firefox
  refuses unsigned add-ons; only ESR/Developer Edition can disable signing.
- `install_url` must point to the signed `.xpi` (an AMO download URL or any
  HTTPS URL you host it at).
- The add-on ID in the template (`site-block-time@padraig333.github.io`)
  matches `browser_specific_settings.gecko.id` in `manifest.json` — keep them
  in sync if you change it.

Edit `firefox/policies.json`, set the real `install_url`, then install it:

- **Linux:** `/etc/firefox/policies/policies.json`
- **macOS:** `/Applications/Firefox.app/Contents/Resources/distribution/policies.json`
- **Windows:** `C:\Program Files\Mozilla Firefox\distribution\policies.json`
  (or the equivalent Group Policy templates)

Verify at `about:policies`. The add-on appears in `about:addons` without a
remove option.

One Firefox-specific note: force-installing does not grant MV3 host
permissions, and without them the blocking rules never match. After install,
open the extension's settings page once and click **Grant access** (or enable
"Access your data for all websites" under the add-on's Permissions tab).
Blocking then stays active from that point on.

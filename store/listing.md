# Store listings

Text to paste into the Chrome Web Store and addons.mozilla.org (AMO) dashboards. Keep this file in step with `src/_locales/en/messages.json` and `PRIVACY.md`.

When a store listing goes live, add its link to the Install section of `README.md`.

Paste text (Summary, Description, Single purpose, justifications, Notes to reviewer) is one line per paragraph or bullet on purpose, because the store forms keep line breaks.

Internal note, do not paste: the Chrome spam rule flags a keyword used 5 or more times. Over the name, summary and description together, the counts are "sync" 3, "scroll" 4, "split view" 3, "side by side" 2 and "compare" 2. Keep each under 5 when you edit. "Tab" is the subject of the extension and is not counted.

## Shared text

### Name

Tandem Scroll

The name is the same in every locale. The search keywords are in the summary.

### Summary

Sync scrolling across two or more tabs. Compare pages side by side or in split view. Runs only in the tabs you choose.

### Description

Tandem Scroll moves two or more tabs together. Scroll one tab, and the others go to the same relative position. Use it to compare two versions of a document, read a translation next to the original, or check a diff in two windows side by side.

How to start:

- Click the toolbar button, select two or more tabs and click "Sync selected tabs".
- Or set a keyboard shortcut. Press it in one tab, then in another tab.
- In a split view, the popup selects both tabs for you. If you already allowed both sites, one shortcut press syncs them. Needs Chrome, or a Firefox version with split view.

Privacy:

- No site access at install. It asks for access only to the sites of the tabs you select, or to all sites in one step if you prefer.
- It runs only in the tabs you select.
- No data leaves your browser. No analytics, no tracking, no network requests.
- Open source under the MIT license.

Limits:

- Pages where only an inner part of the page moves, such as many web apps, are not supported.
- Only web pages (http and https) work. PDF tabs are not supported.

## Chrome Web Store

### Store listing tab

| Field | Value |
| --- | --- |
| Summary | From the manifest (`extDescription`). See "Summary" above. |
| Description | See "Description" above. |
| Category | Tools |
| Language | English. The summary also shows in every other locale in `_locales`; pt_PT repeats pt_BR. |
| Store icon | `src/icons/icon128.png` (128x128). The store asks for 96x96 artwork with 16 px transparent padding. |
| Screenshots | `store/screenshots/chrome-1-select-tabs.png`, `chrome-2-split-view-synced.png`, `chrome-3-site-access-prompt.png`, `chrome-4-first-run.png` (1280x800). |
| Small promo tile | `store/promo-tile-440x280.png`. Optional. |
| Homepage URL | The public repository URL. |
| Support URL | The repository issues URL. |

### Privacy practices tab

**Single purpose**

Tandem Scroll syncs the vertical scroll position of two or more browser tabs that the user selects, so that scrolling one tab scrolls the others.

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `tabs` (optional) | Not granted at install. The popup asks for it only when the user clicks "Show my tabs" or ticks "Show all open tabs". It then lists the user's open tabs by title and address, so the user can pick which to sync. Tab data stays in the browser and is not stored or sent. |
| `scripting` | Adds a small content script to each tab the user syncs. The script reads the scroll position and page height, notes when the user presses a key, clicks or touches the page (not which key), and applies the scroll position from the other synced tabs. It is added only to tabs the user selects, never to all pages. |
| `activeTab` | Lets the keyboard shortcut sync tabs without site access. Each press gives temporary access to the tab where the user presses it, and the scroll script is added to that tab. |
| `storage` | Keeps the IDs of the synced tabs in `chrome.storage.session`, so the sync continues when Chrome stops the idle service worker. This data is in memory only and is deleted when the browser closes. One setting is kept in `chrome.storage.local`: that the user closed the prompt for listing tabs. It holds no tab or site data. |
| Host permissions (optional `http://*/*`, `https://*/*`) | Optional, not granted at install. When the user syncs tabs, Tandem Scroll asks for access to the sites of those tabs only, so it can add the scroll script. The user can also choose "Allow on all sites" in the popup to grant all sites at once. |

**Remote code**

No, I am not using remote code. All code is in the package.

**Data usage**

Tick **Web history**. If the user allows it, the popup reads the titles and addresses of open tabs. The Chrome Web Store user data FAQ says that extensions must disclose data they handle "even when data is processed or stored locally", and it counts information about the websites that a user visits as browsing activity. Tick no other type.

Tick all three certifications:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

The tab data is used only for the tab list in the popup, which meets the Limited Use rule.

**Privacy policy URL**

The public URL of `PRIVACY.md` in the repository.

## AMO (addons.mozilla.org)

| Field | Value |
| --- | --- |
| Name | From the manifest (`extName`). See "Name" above. |
| Summary | See "Summary" above. |
| Description | See "Description" above. |
| Categories | Tabs (up to 2 are allowed; check the list in the submission form) |
| Tags | scroll sync, sync scrolling, split view, side by side, compare |
| License | MIT |
| Homepage | The public repository URL. |
| Support site | The repository issues URL. |
| Privacy policy | Paste `PRIVACY.md`. AMO needs one only when data leaves the device, but it does no harm. |
| Screenshots | `store/screenshots/firefox-1-select-tabs.png`, `firefox-2-synced.png`, `firefox-3-first-run.png` (1280x800). |
| Screenshot captions | 1: Select two or more tabs in the popup and click Sync selected tabs. 2: Two tabs synced: the badge shows ON, and scrolling one tab moves the other. 3: First run: allow the popup to list your open tabs, or click Not now to see only the current tab. |
| Icon | `src/icons/icon128.png`, uploaded under Images. |
| Compatibility | Firefox (desktop) only. Leave Android unticked. |

### Notes to reviewer

The package is plain, unminified JavaScript, copied as is from `src/`. The only generated file is `manifest.json`: `build.sh` merges `manifest/base.json` with `manifest/firefox.json` using `jq`. No bundler, minifier or other build tool is used.

To test:

1. Open two web pages in two tabs.
2. Click the toolbar button. Click "Show my tabs" and allow it, so the popup lists both tabs. Select both tabs and click "Sync selected tabs".
3. Allow site access when Firefox asks.
4. Scroll one tab. The other tab moves to the same relative position.

There are no host permissions and no `tabs` permission at install. The popup asks for `tabs` when the user clicks "Show my tabs", and for optional access per site when the user syncs tabs. The keyboard shortcut has no default key. To test it, set one in Manage Extension Shortcuts.

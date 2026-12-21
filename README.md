# Tandem Scroll

Tandem Scroll scrolls two or more browser tabs together. Scroll one synced tab
and the others follow to the same relative position. It works in Chrome and
Firefox.

It asks for no site access at install, so the browser shows no permission
warning. Later it asks only for the sites of the tabs you sync, and it runs only
in those tabs. To list all your open tabs in the popup, it asks once for
permission to read them. Until you allow that, the popup lists only the current
tab and tabs on sites you already allowed.

| | Chrome | Firefox |
| --- | --- | --- |
| Split view | ![An English and a Spanish page in a Chrome split view, synced at the same step. The popup shows "Syncing 2 tabs".](docs/split-view-chrome.png) | ![The same two pages in a Firefox split view, synced at the same step.](docs/split-view-firefox.png) |
| Two windows | ![Two Chrome windows side by side. The popup lists one tab under Window 1 and one under Window 2, both selected.](docs/two-windows-chrome.png) | ![Two Firefox windows side by side. The popup lists one tab under Window 1 and one under Window 2, both selected.](docs/two-windows-firefox.png) |

## Install

- Chrome: [Tandem Scroll in the Chrome Web Store](https://chromewebstore.google.com/detail/fnalcigllbndcnmpcadgmkfpafiblajc)
- Firefox: [Tandem Scroll on Firefox Add-ons](https://addons.mozilla.org/firefox/addon/tandem-scroll/)

## Requirements

- Chrome 102 or later.
- Firefox 140 or later, desktop only.

## Sync tabs from the toolbar

1. Click the Tandem Scroll button on the toolbar.
   The first time, click **Show my tabs** and then **Allow** so the popup can
   list your open tabs. You can turn this on or off later with **Show all open tabs**.
2. Select two or more tabs in the list.
3. Click **Sync selected tabs**.
4. If the browser asks for site access, click **Allow**.

To stop, open the popup and click **Stop sync**.

The badge on the toolbar button shows the state of the current tab:

| Badge | Meaning |
| --- | --- |
| `ON` | This tab is synced. |
| `1` | You pressed the shortcut in this tab. Press it in a second tab to sync them. |
| `×` | Sync failed for this tab, or the tab went to a page that cannot sync. The badge clears after 3 seconds. |

## Sync tabs with a keyboard shortcut

The shortcut has no default key. Set one first:

1. Open the popup and click **Set shortcut**.
2. Set a key combination for Tandem Scroll.

Then use it:

1. Press the shortcut in the first tab. The badge shows `1`.
2. Within 15 seconds, press the shortcut in the second tab.
3. To stop syncing, press the shortcut in any synced tab. This stops all tabs.

To cancel after the first press, press the shortcut again in the same tab.

The shortcut needs no site access. Each press gives access to the tab you press
it in, and to no other tab.

Rules for the key combination:

- Chrome needs Ctrl or Alt, but not both, plus a key. Shift is optional. For
  example, Ctrl+Shift+Y and Alt+Shift+Y work, but Ctrl+Alt+Y does not. On a Mac,
  you can also use Command or MacCtrl.
- Firefox keeps its own shortcuts. For example, Ctrl+Shift+Y opens Downloads in
  Firefox, so it does not reach the extension. Alt+Shift+Y works.

## Split view

Chrome and Firefox can show two tabs side by side in one window, as a split
view. If the current tab is in a split view, the popup selects its tabs for you
and shows a **Sync split view** button.

In a split view, one shortcut press syncs all the tabs in it if you already
allowed the sites of the other tabs. If you did not, press the shortcut again in
the other tab.

Older Firefox versions have no split view. Tested in Chrome 155 and Firefox 158.

## Site access

The browser asks for access the first time you sync a site. A site is a scheme
and a host name, for example `https://example.com`. The port does not count, and
`http` and `https` are separate sites.

To allow all sites at once, tick **Allow on all sites** in the popup. Clear the
box to remove that access. Chrome then also removes the sites you allowed one at
a time, so the next sync asks again. Firefox keeps them.

You can also change site access in the browser settings:

- Chrome: open `chrome://extensions`, then **Details** for Tandem Scroll.
- Firefox: open `about:addons`, then the **Permissions** tab of Tandem Scroll.

## Language and theme

The popup follows the browser's language and its light or dark setting. It has
18 languages. To change the language, change the browser's. Portugal gets the
Brazilian Portuguese text. Any other language gets English.

## Pin the button to the toolbar

- Firefox puts the button on the toolbar when you install the extension.
- Chrome cannot do this for an extension. Click the puzzle-piece icon on the
  toolbar, then click the pin next to Tandem Scroll.

## Limits

- Only the scroll position of the page itself syncs. Pages that scroll an inner
  part, such as many web apps and document viewers, do not sync.
- Tabs sync by relative position, not by pixels. On pages of different length,
  the same percentage of each page shows.
- PDF tabs cannot sync. Sync stops with an error if you pick one, and a synced
  tab that opens a PDF leaves the sync.
- Only vertical scrolling syncs. Horizontal scrolling and scrolling inside frames
  do not.
- Only `http` and `https` pages can sync. Browser pages and local files are not
  in the list. Browser store pages are listed, but the browser blocks extensions
  there, so sync fails.
- A tab stops syncing when it loses site access: you remove access to its site,
  or it goes to a site you did not allow.
- On very heavy pages, such as large files on GitHub, the other tabs can follow a
  few frames late.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| Optional `tabs` | Asked for when you click **Show my tabs** or tick **Show all open tabs**. Shows the titles and addresses of your open tabs in the popup list. |
| `scripting` | Adds the scroll script to the tabs you sync. |
| `activeTab` | Lets the keyboard shortcut sync without site access. |
| `storage` | Keeps the current sync in memory while the browser is open, and remembers that you closed the **Show my tabs** card. |
| Optional site access (`http://*/*`, `https://*/*`) | Asked for each site when you sync it. |

Tandem Scroll collects no data and makes no network requests. See
[PRIVACY.md](PRIVACY.md).

## Build from source

You need `bash`, GNU coreutils and findutils, `jq` and `zip`.

```sh
./build.sh
```

The script deletes `dist/`, then writes `dist/chrome/`, `dist/firefox/` and a zip
file for each browser. The same commit and tool versions give identical zips.

To load the build without the store:

- Chrome: open `chrome://extensions`, turn on **Developer mode**, click **Load
  unpacked** and select `dist/chrome`.
- Firefox: open `about:debugging#/runtime/this-firefox`, click **Load Temporary
  Add-on** and select `dist/firefox/manifest.json`.

## License

MIT. See [LICENSE](LICENSE).

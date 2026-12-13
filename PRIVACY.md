# Privacy policy for Tandem Scroll

Effective date: 12 December 2026

Tandem Scroll collects no personal data. It sends no data out of your browser,
and it makes no network requests. It has no analytics, no tracking and no ads.

## Data the extension reads

| Data | When | What the extension does with it |
| --- | --- | --- |
| Titles and addresses of your open tabs, in all windows | When you open the popup, if you allowed it with **Show my tabs** or **Show all open tabs**. If you did not, only the current tab and tabs on sites that you allowed. | Shows them in the popup list so that you can select tabs. The popup does not save them. |
| Addresses of the tabs that you sync | When you start a sync, press the shortcut, or a synced tab loads a new page | Checks that the page is a web page and that the extension has access to its site. |
| Scroll position and page height, and the time of your last key press, click or touch | Only in the tabs that you sync | Calculates the relative scroll position and sends it to the other synced tabs. The time tells your scrolls apart from scrolls that the page makes. |
| Tab ID numbers | While a sync runs or starts | Keeps track of which tabs to sync. |

To read the scroll position, the extension adds a small script to each tab that
you sync. This script reads the scroll position and page height. It also notes
when you press a key, click or touch the page, so it can tell your scrolls from
scrolls that the page makes. It does not read which key you press. The extension
does not read the text, forms, cookies or other content of the pages
that you visit. The extension contains all of its code. It loads no code from the
internet.

## Data the extension keeps

The extension keeps these items in the browser's session storage:

- The tab ID numbers of the current sync, and which of these tabs use site access.
- A start request: the tab ID numbers that you selected and the time. It exists
  for the case where the browser closes the popup while it asks you for site
  access. The extension deletes it when the sync starts or you deny access, and
  ignores it after 60 seconds.

Session storage is in memory only. The browser deletes it when you close the
browser, or when the extension is reloaded or updated.

The extension keeps one setting in the browser's local storage, which is saved on
disk: `tabsPromptDismissed`, which records that you clicked **Not now** or turned
off **Show all open tabs**. It holds no tab or site data. The browser deletes it
when you remove the extension.

The extension writes nothing else to disk. The browser saves the permissions that
you allow, as it does for all extensions.

## Data the extension shares

None. The extension sends no data to the developer or to any other person or
company. It does not sell or transfer data.

## Site access

The extension can run in a page in two ways:

- Site access. The extension asks for access to a site when you sync a tab of that
  site. If you select **Allow on all sites**, it asks once for access to all `http`
  and `https` sites.
- The keyboard shortcut. When you press it in a tab, the browser gives the
  extension temporary access to that tab only, with no prompt. This access ends
  when the tab goes to a different site or closes.

You can remove site access at any time in the browser settings.

## Changes to this policy

If this policy changes, the new version will be in this file, with a new
effective date.

## Contact

Open an issue in the project repository.

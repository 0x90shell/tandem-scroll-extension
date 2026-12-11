"use strict";

const ERROR_MESSAGES = {
  "not-eligible": "errNotEligible",
  "no-site-access": "errNoSiteAccess",
  "inject-failed": "errInjectFailed",
  "access-denied": "errAccessDenied"
};

let splitTabIds = [];
// Tab id -> url, so the click handler can build site patterns without awaiting.
const tabUrls = new Map();

function i18n(key, substitutions) {
  return chrome.i18n.getMessage(key, substitutions);
}

function $(id) {
  return document.getElementById(id);
}

document.addEventListener("DOMContentLoaded", function () {
  // Tag of the translation in use. @@ui_locale is the browser's language, which
  // is wrong when the text falls back to English.
  document.documentElement.lang = i18n("locale");
  document.querySelectorAll("[data-i18n]").forEach(function (el) {
    el.textContent = i18n(el.dataset.i18n);
  });
  $("btn-sync").addEventListener("click", function () { startSync(selectedIds(), this); });
  $("btn-split-sync").addEventListener("click", function () { startSync(splitTabIds, this); });
  $("btn-stop").addEventListener("click", stopSync);
  $("allow-all").addEventListener("change", setAllSites);
  $("change-shortcut").addEventListener("click", openShortcutSettings);
  showAllSitesState();
  showShortcut();
  // The session can change while the popup is open (shortcut, revoked access,
  // closed tab, a grant that starts a queued sync).
  chrome.runtime.onMessage.addListener(function (msg) {
    if (msg.type !== "session-changed") return;
    chrome.runtime.sendMessage({ type: "get-session" }, function (resp) {
      if (resp && resp.session) showActive(resp.session.tabIds);
      else if (!$("active-section").hidden) showSetup();
    });
  });
  // Keep URLs current while the popup is open; the click handler cannot await a query.
  chrome.tabs.onUpdated.addListener(function (tabId, changeInfo) {
    if (changeInfo.url && tabUrls.has(tabId)) tabUrls.set(tabId, changeInfo.url);
  });

  chrome.runtime.sendMessage({ type: "get-session" }, function (resp) {
    if (resp && resp.session) showActive(resp.session.tabIds);
    else showSetup();
  });
});

function showError(reason) {
  const el = $("error");
  el.textContent = i18n(ERROR_MESSAGES[reason] || "errGeneric");
  el.hidden = false;
}

function showActive(tabIds) {
  $("error").hidden = true;
  $("setup-section").hidden = true;
  $("split-section").hidden = true;
  $("active-section").hidden = false;
  $("active-info").textContent = i18n("activeTabCount", [String(tabIds.length)]);
}

async function showSetup() {
  $("active-section").hidden = true;
  $("setup-section").hidden = false;
  $("btn-split-sync").disabled = false;

  const tabs = (await chrome.tabs.query({})).filter(function (tab) { return isEligible(tab.url); });
  tabUrls.clear();
  tabs.forEach(function (tab) { tabUrls.set(tab.id, tab.url); });
  renderTabs(tabs);

  // Offer the split view that the current tab is part of, if any.
  // Older browsers have no splitViewId; -1 means the tab is not in a split view.
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  const splitViewId = active && typeof active.splitViewId === "number" ? active.splitViewId : -1;
  splitTabIds = splitViewId === -1 ? [] : tabs
    .filter(function (tab) { return tab.splitViewId === splitViewId; })
    .map(function (tab) { return tab.id; });
  $("split-section").hidden = splitTabIds.length < 2;

  // Preselect the split view tabs; setting checked from code fires no change event.
  if (splitTabIds.length >= 2) {
    document.querySelectorAll("#tab-list input").forEach(function (cb) {
      if (splitTabIds.includes(Number(cb.value))) cb.checked = true;
    });
  }
  $("btn-sync").disabled = selectedIds().length < 2;
}

function renderTabs(tabs) {
  const list = $("tab-list");
  list.textContent = "";

  if (tabs.length === 0) {
    const none = document.createElement("div");
    none.className = "none";
    none.textContent = i18n("noTabs");
    list.appendChild(none);
    return;
  }

  const byWindow = new Map();
  for (const tab of tabs) {
    if (!byWindow.has(tab.windowId)) byWindow.set(tab.windowId, []);
    byWindow.get(tab.windowId).push(tab);
  }

  let windowNum = 0;
  for (const windowTabs of byWindow.values()) {
    windowNum++;
    if (byWindow.size > 1) {
      const header = document.createElement("div");
      header.className = "window-header";
      header.textContent = i18n("windowLabel", [String(windowNum)]);
      list.appendChild(header);
    }
    for (const tab of windowTabs) {
      const label = document.createElement("label");
      label.className = "tab-item";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = tab.id;
      cb.addEventListener("change", function () {
        $("btn-sync").disabled = selectedIds().length < 2;
      });

      const title = document.createElement("div");
      title.className = "tab-title";
      title.textContent = tab.title || i18n("untitled");

      const url = document.createElement("div");
      url.className = "tab-url";
      url.textContent = shortUrl(tab.url);

      const info = document.createElement("div");
      info.className = "tab-info";
      info.appendChild(title);
      info.appendChild(url);

      label.appendChild(cb);
      label.appendChild(info);
      list.appendChild(label);
    }
  }
}

function selectedIds() {
  return Array.from(document.querySelectorAll("#tab-list input:checked"))
    .map(function (cb) { return Number(cb.value); });
}

// permissions.request must run synchronously in the click handler, or the browser
// no longer treats it as a user action. It returns true at once for sites already
// granted. The queued request lets the background start the session if the
// popup closes while the prompt is open.
function startSync(tabIds, btn) {
  if (tabIds.length < 2) return;
  btn.disabled = true;
  $("error").hidden = true;
  const urls = tabIds.map(function (id) { return tabUrls.get(id); });
  if (!urls.every(isEligible)) {
    showError("not-eligible");
    btn.disabled = false;
    return;
  }
  const origins = [...new Set(urls.map(sitePattern))];
  chrome.runtime.sendMessage({ type: "queue-start", tabIds: tabIds }).catch(noop);
  chrome.permissions.request({ origins: origins }).then(function (granted) {
    if (!granted) {
      clearQueuedStart();
      showError("access-denied");
      btn.disabled = false;
      return;
    }
    chrome.runtime.sendMessage({ type: "start-sync", tabIds: tabIds }, function (resp) {
      if (resp && resp.ok) {
        showActive(resp.tabIds);
      } else {
        showError(resp && resp.reason);
        btn.disabled = false;
      }
    });
  }, function () {
    clearQueuedStart();
    showError();
    btn.disabled = false;
  });
}

function clearQueuedStart() {
  chrome.runtime.sendMessage({ type: "queue-start", tabIds: null }).catch(noop);
}

function showAllSitesState() {
  chrome.permissions.contains({ origins: ALL_SITES }).then(function (granted) {
    $("allow-all").checked = granted;
  });
}

// Unchecking removes access to all sites. Chrome also drops sites granted one by
// one, so the next sync asks again; Firefox keeps them.
function setAllSites() {
  // A queued start from an earlier, failed sync must not start on this grant.
  clearQueuedStart();
  const change = this.checked
    ? chrome.permissions.request({ origins: ALL_SITES })
    : chrome.permissions.remove({ origins: ALL_SITES });
  change.catch(noop).then(showAllSitesState);
}

function showShortcut() {
  // Firefox for Android has no commands API.
  if (!chrome.commands || !chrome.commands.getAll) return;
  chrome.commands.getAll().then(function (commands) {
    const quickSync = commands.find(function (c) { return c.name === "quick-sync"; });
    $("shortcut-text").textContent = quickSync && quickSync.shortcut
      ? i18n("shortcutLabel", [quickSync.shortcut])
      : i18n("shortcutNotSet");
    $("shortcut-row").hidden = false;
  }).catch(noop);
}

function openShortcutSettings(event) {
  event.preventDefault();
  // Firefox has openShortcutSettings; Chrome only has its shortcuts page.
  if (chrome.commands.openShortcutSettings) chrome.commands.openShortcutSettings();
  else chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  window.close();
}

function stopSync() {
  const btn = $("btn-stop");
  btn.disabled = true;
  chrome.runtime.sendMessage({ type: "stop-sync" }, function () {
    btn.disabled = false;
    showSetup();
  });
}

function shortUrl(url) {
  const u = new URL(url);
  const path = u.pathname.length > 30 ? u.pathname.slice(0, 30) + "..." : u.pathname;
  return u.hostname + path;
}

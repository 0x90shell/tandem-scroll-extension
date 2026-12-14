"use strict";

// Chrome runs this file as a service worker; Firefox lists common.js in the manifest.
if (typeof importScripts === "function") importScripts("common.js");

const SESSION_KEY = "session";
const QUEUE_KEY = "queuedStart";
const QUEUE_TTL_MS = 60000;
const QUICK_SYNC_TIMEOUT_MS = 15000;
const ERROR_BADGE_TIMEOUT_MS = 3000;

// One session at most: { tabIds, siteTabIds }. siteTabIds rely on granted site
// access; the rest came from the shortcut (activeTab). Mirrored to storage.session
// so it survives the background being stopped while idle.
let session = null;
const ready = chrome.storage.session.get(SESSION_KEY)
  .then(function (stored) { session = stored[SESSION_KEY] || null; })
  .catch(noop);

let pendingQuickSync = null;
let quickSyncTimer = null;

function inSession(tabId) {
  return session !== null && session.tabIds.includes(tabId);
}

const BADGES = {
  none: { text: "" },
  pending: { text: "1", color: "#2563eb" },
  syncing: { text: "ON", color: "#16a34a" },
  error: { text: "×", color: "#dc2626" }
};

// Badges are per tab so only the synced tabs show "ON".
function setBadge(tabId, kind) {
  const badge = BADGES[kind];
  chrome.action.setBadgeText({ tabId: tabId, text: badge.text }).catch(noop);
  if (badge.color) chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: badge.color }).catch(noop);
}

function resetBadge(tabId) {
  setBadge(tabId, inSession(tabId) ? "syncing" : "none");
}

function flashError(tabId) {
  setBadge(tabId, "error");
  setTimeout(function () { resetBadge(tabId); }, ERROR_BADGE_TIMEOUT_MS);
}

// Every session change goes through here; an open popup is told so it can redraw.
function saveSession() {
  chrome.runtime.sendMessage({ type: "session-changed" }).catch(noop);
  return session
    ? chrome.storage.session.set({ [SESSION_KEY]: session })
    : chrome.storage.session.remove(SESSION_KEY);
}

// Tabs in keepTabIds are about to join a new session. They get no sync-stop,
// because it could arrive after the new content script and stop it.
function stopSession(keepTabIds) {
  if (!session) return Promise.resolve();
  const tabIds = session.tabIds;
  session = null;
  tabIds.forEach(function (tabId) {
    if (keepTabIds && keepTabIds.includes(tabId)) return;
    chrome.tabs.sendMessage(tabId, { type: "sync-stop" }).catch(noop);
    resetBadge(tabId);
  });
  return saveSession();
}

function removeFromSession(tabId) {
  if (!inSession(tabId)) return Promise.resolve();
  session.tabIds = session.tabIds.filter(function (id) { return id !== tabId; });
  session.siteTabIds = session.siteTabIds.filter(function (id) { return id !== tabId; });
  resetBadge(tabId);
  if (session.tabIds.length < 2) return stopSession();
  return saveSession();
}

// Tabs whose last inject found a PDF. An entry stays until the tab's next inject
// or its close.
const pdfTabs = new Set();

// Picks the error message after injection fails: a PDF, site access missing, or
// the page blocks extensions.
function failureReason(tabs) {
  if (tabs.some(function (tab) { return pdfTabs.has(tab.id); })) return Promise.resolve("pdf");
  const origins = tabs.map(function (tab) { return sitePattern(tab.url); });
  return chrome.permissions.contains({ origins: origins })
    .then(function (granted) { return granted ? "inject-failed" : "no-site-access"; })
    .catch(function () { return "inject-failed"; });
}

// Runs fn after the tab's earlier queued work, so a navigation check never pings
// a tab while content.js is still loading in it. A call waits at most 5 s for
// earlier work, since a page can hang on a dialog. fn must not wait on its own
// tab's queue.
const tabQueues = new Map();
function queueForTab(tabId, fn) {
  let timer;
  const limit = new Promise(function (r) { timer = setTimeout(r, 5000); });
  const run = Promise.race([tabQueues.get(tabId), limit])
    .then(function () { clearTimeout(timer); return ready; })
    .then(fn);
  const tail = run.catch(noop);
  tabQueues.set(tabId, tail);
  tail.then(function () { if (tabQueues.get(tabId) === tail) tabQueues.delete(tabId); });
  return run;
}

// inject, but after the tab's other queued work.
function inject(tabId) {
  return queueForTab(tabId, function () { return injectNow(tabId); });
}

// Resolves true if content.js is running in a tab that is still in the session;
// false if injection failed, the page is a PDF or the tab left the session
// meanwhile. A new copy replaces the old one, which loses any scroll the old one
// was about to send.
function injectNow(tabId) {
  pdfTabs.delete(tabId);
  return chrome.scripting.executeScript({ target: { tabId: tabId }, files: ["content.js"] })
    .then(function (results) {
      const result = results && results[0] && results[0].result;
      if (result === "pdf") pdfTabs.add(tabId);
      if (result !== true) return false;
      // The session may have changed while the script was loading.
      if (!inSession(tabId)) {
        chrome.tabs.sendMessage(tabId, { type: "sync-stop" }).catch(noop);
        return false;
      }
      resetBadge(tabId);
      return true;
    }, function () { return false; });
}

async function createSession(ids, siteTabIds) {
  const tabs = await Promise.all(ids.map(function (id) {
    return chrome.tabs.get(id).catch(function () { return null; });
  }));
  if (tabs.some(function (tab) { return !tab; })) return { ok: false, reason: "not-eligible" };
  // Without "tabs", the browser hides the url of a tab the extension cannot access.
  if (tabs.some(function (tab) { return tab.url === undefined; })) return { ok: false, reason: "no-site-access" };
  if (tabs.some(function (tab) { return !isEligible(tab.url); })) return { ok: false, reason: "not-eligible" };

  // Also track shortcut tabs whose site is granted, so revoking it drops them.
  const granted = await Promise.all(tabs.map(function (tab) {
    return chrome.permissions.contains({ origins: [sitePattern(tab.url)] }).catch(function () { return false; });
  }));
  const siteIds = ids.filter(function (id, i) { return siteTabIds.includes(id) || granted[i]; });

  await stopSession(ids);
  const created = { tabIds: ids, siteTabIds: siteIds };
  session = created;
  await saveSession();
  const injected = await Promise.all(ids.map(inject));
  // A newer start request may have replaced this session while it was injecting.
  if (session !== created) return { ok: false, reason: "superseded" };
  // Tabs closed meanwhile have already left the session; only real failures count.
  if (ids.some(function (id, i) { return !injected[i] && inSession(id); })) {
    await stopSession();
    return { ok: false, reason: await failureReason(tabs) };
  }
  return { ok: true, tabIds: session.tabIds };
}

// Overlapping starts for the same tabs share one result, so the popup and
// permissions.onAdded cannot undo each other.
const starting = new Map();

function startSession(tabIds, siteTabIds) {
  if (!Array.isArray(tabIds)) return Promise.resolve({ ok: false, reason: "bad-request" });
  const ids = [...new Set(tabIds)];
  if (ids.length < 2) return Promise.resolve({ ok: false, reason: "bad-request" });
  const sorted = function (list) { return list.slice().sort(function (a, b) { return a - b; }).join(","); };
  const siteIds = [...new Set(siteTabIds)];
  const key = sorted(ids) + "|" + sorted(siteIds);
  if (!starting.has(key)) {
    starting.set(key, createSession(ids, siteIds).finally(function () { starting.delete(key); }));
  }
  return starting.get(key);
}

// Ratios, not pixels, because the synced pages have different heights.
function relayScroll(fromTabId, ratio) {
  if (!inSession(fromTabId) || typeof ratio !== "number" || !isFinite(ratio)) return;
  session.tabIds.forEach(function (tabId) {
    if (tabId === fromTabId) return;
    chrome.tabs.sendMessage(tabId, { type: "apply-scroll", ratio: ratio }).catch(noop);
  });
}

async function handleMessage(msg, sender) {
  // Content scripts may only report scrolling; control messages come from extension pages.
  if (!sender.url || !sender.url.startsWith(chrome.runtime.getURL(""))) {
    if (!sender.tab) return;
    if (msg.type === "scroll-update") relayScroll(sender.tab.id, msg.ratio);
    return;
  }
  if (msg.type === "get-session") return { session: session };
  if (msg.type === "queue-start") return setQueuedStart(msg.tabIds);
  if (msg.type === "start-sync") {
    await setQueuedStart(null);
    return startSession(msg.tabIds, msg.tabIds);
  }
  if (msg.type === "stop-sync") await stopSession();
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  // Scroll updates arrive every frame and need no reply, so no channel is kept open.
  if (msg.type === "scroll-update") {
    ready.then(function () { handleMessage(msg, sender); });
    return false;
  }
  ready
    .then(function () { return handleMessage(msg, sender); })
    .then(sendResponse, function () { sendResponse({ ok: false, reason: "error" }); });
  return true;
});

function setPendingQuickSync(tabId) {
  if (pendingQuickSync !== null) resetBadge(pendingQuickSync);
  pendingQuickSync = tabId;
  clearTimeout(quickSyncTimer);
  if (tabId !== null) {
    setBadge(tabId, "pending");
    quickSyncTimer = setTimeout(function () { setPendingQuickSync(null); }, QUICK_SYNC_TIMEOUT_MS);
  }
}

// Press the shortcut in tab A, then in tab B, to sync them. In a split view,
// one press syncs every tab in it if the others' sites are already allowed.
// Pressing it in a synced tab stops the session; pressing it twice in A cancels.
async function quickSync(tab) {
  if (!tab) return;
  if (!isEligible(tab.url)) {
    flashError(tab.id);
    return;
  }
  if (inSession(tab.id)) {
    await stopSession();
    return;
  }
  if (pendingQuickSync === null) {
    // Mark A pending before any await, so a press elsewhere meanwhile pairs with A.
    setPendingQuickSync(tab.id);
    await syncSplitPartners(tab);
    return;
  }
  const firstTabId = pendingQuickSync;
  setPendingQuickSync(null);
  if (firstTabId === tab.id) return;
  const result = await startSession([firstTabId, tab.id], [])
    .catch(function () { return { ok: false }; });
  if (!result.ok) flashError(tab.id);
}

// The press grants activeTab to this tab only. The other split tabs need site
// access already; if not, the second press supplies it.
async function syncSplitPartners(tab) {
  if (typeof tab.splitViewId !== "number" || tab.splitViewId === -1) return;
  const partners = (await chrome.tabs.query({ windowId: tab.windowId }))
    .filter(function (t) { return t.splitViewId === tab.splitViewId && t.id !== tab.id; });
  // A non-web tab in the split cannot sync; A stays pending so a second press can
  // still pair it.
  if (partners.length === 0 || !partners.every(function (t) { return isEligible(t.url); })) return;
  const partnerIds = partners.map(function (t) { return t.id; });
  const granted = await hasSiteAccess(partnerIds);
  // Another press may have used or replaced the pending tab meanwhile.
  if (!granted || pendingQuickSync !== tab.id || inSession(tab.id)) return;
  setPendingQuickSync(null);
  const result = await startSession([tab.id].concat(partnerIds), partnerIds)
    .catch(function () { return { ok: false }; });
  if (!result.ok) flashError(tab.id);
}

chrome.commands.onCommand.addListener(function (command, tab) {
  if (command !== "quick-sync") return;
  ready.then(function () { return quickSync(tab); }).catch(noop);
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  pdfTabs.delete(tabId);
  if (pendingQuickSync === tabId) setPendingQuickSync(null);
  ready.then(function () { return removeFromSession(tabId); });
});

// Chrome swaps in a new tab id when a prerendered page is shown.
chrome.tabs.onReplaced.addListener(function (addedTabId, removedTabId) {
  ready.then(function () {
    if (!inSession(removedTabId)) return;
    const swap = function (id) { return id === removedTabId ? addedTabId : id; };
    session.tabIds = session.tabIds.map(swap);
    session.siteTabIds = session.siteTabIds.map(swap);
    return saveSession()
      .then(function () { return inject(addedTabId); })
      .then(function (ok) { if (!ok) return removeFromSession(addedTabId); });
  });
});

// Resolves true if a content script answers in the tab's top frame. It has no
// timeout, since giving up early would inject over a live copy.
function isAlive(tabId) {
  return chrome.tabs.sendMessage(tabId, { type: "ping" }, { frameId: 0 })
    .then(function (r) { return r === true; }, function () { return false; });
}

// A new document has no content script; inject it again. A hash change or
// pushState also fires "complete" but keeps the document, and a second copy
// would drop the scroll the first was about to send. The check is queued before
// any await, so two close "complete" events cannot both inject.
chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== "complete") return;
  queueForTab(tabId, async function () {
    if (!inSession(tabId)) return;
    if (isEligible(tab.url)) {
      // Same document, or a back-forward cache restore (which clears the
      // badge): keep the live copy.
      if (await isAlive(tabId)) {
        resetBadge(tabId);
        return;
      }
      if (await injectNow(tabId)) return;
    }
    await removeFromSession(tabId);
    flashError(tabId);
  }).catch(noop);
});

// The popup queues its start request before asking for site access, because
// Firefox may close the popup while the prompt is open. The grant then starts
// the session here. A denied prompt fires no event, so the queue expires.
function setQueuedStart(tabIds) {
  return Array.isArray(tabIds)
    ? chrome.storage.session.set({ [QUEUE_KEY]: { tabIds: tabIds, time: Date.now() } })
    : chrome.storage.session.remove(QUEUE_KEY);
}

async function hasSiteAccess(tabIds) {
  const tabs = await Promise.all(tabIds.map(function (id) {
    return chrome.tabs.get(id).catch(function () { return null; });
  }));
  if (tabs.some(function (tab) { return !tab || !isEligible(tab.url); })) return false;
  return chrome.permissions.contains({
    origins: tabs.map(function (tab) { return sitePattern(tab.url); })
  });
}

chrome.permissions.onAdded.addListener(function (added) {
  // A grant of "tabs" alone gives no site access.
  if (!added.origins || added.origins.length === 0) return;
  ready.then(async function () {
    const queued = (await chrome.storage.session.get(QUEUE_KEY))[QUEUE_KEY];
    if (!queued) return;
    await setQueuedStart(null);
    if (Date.now() - queued.time > QUEUE_TTL_MS) return;
    if (!(await hasSiteAccess(queued.tabIds))) {
      queued.tabIds.forEach(flashError);
      return;
    }
    const result = await startSession(queued.tabIds, queued.tabIds);
    if (!result.ok) queued.tabIds.forEach(flashError);
  }).catch(noop);
});

// Site access removed in the browser's settings: drop the tabs that lost it.
chrome.permissions.onRemoved.addListener(function () {
  ready.then(async function () {
    if (!session) return;
    for (const tabId of session.siteTabIds.slice()) {
      if (await hasSiteAccess([tabId])) continue;
      // The session may have been stopped or replaced while checking.
      if (!session || !session.siteTabIds.includes(tabId)) continue;
      chrome.tabs.sendMessage(tabId, { type: "sync-stop" }).catch(noop);
      await removeFromSession(tabId);
    }
  }).catch(noop);
});

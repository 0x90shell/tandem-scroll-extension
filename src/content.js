"use strict";

(function () {
  // Chrome runs this in its PDF viewer page, which does not scroll with the PDF.
  // The result tells the background that this tab cannot sync.
  if (document.contentType === "application/pdf") return "pdf";

  // Dispose any earlier copy, including an orphan from an extension update. The
  // property is in the isolated world, so the page cannot reach it.
  try {
    if (typeof window.__tabScrollSyncDispose === "function") window.__tabScrollSyncDispose();
  } catch (e) {
    // Start anyway if the old copy fails to clean up.
  }

  let frame = 0;
  // Only scrolls made by the user or the page are sent, not the ones that come
  // from following another tab or from scroll anchoring.
  let appliedAt = -Infinity; // last position applied from another tab
  let appliedTop = null; // where that put the page, until its scroll event
  let inputAt = -Infinity; // last user input in this tab
  let held = false; // pointer or touch down, as in a scrollbar drag
  // Time of the last page height change, from a ResizeObserver so onScroll never
  // forces a layout. Heights are read at start, because in a background tab the
  // first callback can come late.
  let resizedAt = -Infinity;
  let missed = false; // a scroll came while a decision was pending
  const heights = new WeakMap();
  const observer = new ResizeObserver(function (entries) {
    entries.forEach(function (entry) {
      const h = entry.target.getBoundingClientRect().height;
      if (heights.get(entry.target) !== h) resizedAt = performance.now();
      heights.set(entry.target, h);
    });
  });
  // Watches body for added children, for pages where html and body do not grow.
  // Also watches html and the document, for sites that replace body. root and
  // body hold the html and body now watched.
  let root = null;
  let body = null;
  const added = new MutationObserver(function (records) {
    if (document.documentElement !== root || document.body !== body) {
      resizedAt = performance.now();
      watch(false);
      return;
    }
    records.forEach(function (record) {
      if (record.target !== body) return;
      resizedAt = performance.now();
      record.addedNodes.forEach(function (node) {
        if (node.nodeType === 1) observer.observe(node);
      });
      // A removed node would report its collapse to 0 as a size change.
      record.removedNodes.forEach(function (node) {
        if (node.nodeType === 1) observer.unobserve(node);
      });
    });
  });

  // With html and body at height 100%, only their children change size. After a
  // body swap the heights are not read, because that forces a layout. The first
  // observer callback counts as a size change anyway.
  function watch(readHeights) {
    observer.disconnect();
    added.disconnect();
    root = document.documentElement;
    body = document.body;
    [root, body].concat(body ? Array.from(body.children) : []).forEach(function (el) {
      if (!el) return;
      if (readHeights) heights.set(el, el.getBoundingClientRect().height);
      observer.observe(el);
    });
    added.observe(document, { childList: true });
    if (root) added.observe(root, { childList: true });
    if (body) added.observe(body, { childList: true });
  }

  function maxScroll() {
    const el = document.scrollingElement || document.documentElement;
    return el.scrollHeight - el.clientHeight;
  }

  function send() {
    frame = 0;
    missed = false;
    const max = maxScroll();
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    try {
      chrome.runtime.sendMessage({ type: "scroll-update", ratio: ratio }).catch(function () {});
    } catch (e) {
      dispose();
    }
  }

  function onInput(e) {
    const t = e.composedPath()[0];
    if (e.type === "keydown" && t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    inputAt = performance.now();
    if (e.type === "touchstart" || ((e.type === "pointerdown" || e.type === "mousedown") && e.button === 0)) held = true;
  }

  function onRelease(e) {
    // The capture listener also sees blur from elements; only the window's counts.
    if (e.type === "blur" && e.target !== window) return;
    held = false;
  }

  function onScroll() {
    const now = performance.now();
    // A release can be lost, for example to a context menu.
    if (held && now - inputAt > 10000) held = false;
    const following = inputAt < appliedAt;
    // First scroll event after our scrollTo. In a background tab it can include
    // a later layout shift, so the position may differ.
    const ownScroll = appliedTop !== null && (following || Math.abs(window.scrollY - appliedTop) <= 1);
    appliedTop = null;
    if (ownScroll) return;
    if (frame) {
      missed = true;
      return;
    }
    // The page still moving right after it followed, such as a layout shift.
    if (following && now - appliedAt < 300) return;
    if (held || now - inputAt < 1000) {
      frame = requestAnimationFrame(send);
      return;
    }
    // No recent input: the page scrolled itself, or scroll anchoring moved it
    // after a size change. The observer can report that change up to a frame
    // after this event, so decide a frame later.
    frame = requestAnimationFrame(function () {
      frame = requestAnimationFrame(function () {
        if (resizedAt <= now - 100) return send();
        frame = 0;
        // Decide again on a scroll that came while waiting.
        if (missed) {
          missed = false;
          onScroll();
        }
      });
    });
  }

  function applyRatio(r) {
    if (typeof r !== "number" || !isFinite(r)) return;
    const target = Math.round(Math.min(1, Math.max(0, r)) * maxScroll());
    if (Math.abs(window.scrollY - target) < 2) return;
    appliedAt = performance.now();
    appliedTop = target;
    // "instant" overrides CSS smooth scrolling, whose in-between positions would
    // look like user scrolls and be sent back.
    window.scrollTo({ top: target, behavior: "instant" });
    // A page that cannot scroll there fires no scroll event; forget the target
    // once the frame's scroll events have run.
    requestAnimationFrame(function () {
      appliedTop = null;
    });
  }

  function onMessage(msg, sender, sendResponse) {
    if (msg.type === "apply-scroll") applyRatio(msg.ratio);
    else if (msg.type === "sync-stop") dispose();
    else if (msg.type === "ping") sendResponse(true);
  }

  const INPUT = ["wheel", "keydown", "pointerdown", "mousedown", "touchstart"];
  // blur: a release outside the window, for example after Alt+Tab, never comes.
  const RELEASE = ["pointerup", "pointercancel", "mouseup", "touchend", "touchcancel", "dragend", "blur"];

  function dispose() {
    observer.disconnect();
    added.disconnect();
    window.removeEventListener("scroll", onScroll);
    INPUT.forEach(function (type) {
      window.removeEventListener(type, onInput, true);
    });
    RELEASE.forEach(function (type) {
      window.removeEventListener(type, onRelease, true);
    });
    document.removeEventListener("visibilitychange", onRelease);
    cancelAnimationFrame(frame);
    try {
      chrome.runtime.onMessage.removeListener(onMessage);
    } catch (e) {
      // Throws in an orphan, whose extension context is gone.
    }
    if (window.__tabScrollSyncDispose === dispose) delete window.__tabScrollSyncDispose;
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  watch(true);
  INPUT.forEach(function (type) {
    window.addEventListener(type, onInput, { capture: true, passive: true });
  });
  RELEASE.forEach(function (type) {
    window.addEventListener(type, onRelease, { capture: true, passive: true });
  });
  document.addEventListener("visibilitychange", onRelease);
  chrome.runtime.onMessage.addListener(onMessage);
  window.__tabScrollSyncDispose = dispose;
  return true;
})();

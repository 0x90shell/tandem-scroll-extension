"use strict";

(function () {
  // Dispose any earlier copy, including an orphan from an extension update. The
  // property is in the isolated world, so the page cannot reach it.
  try {
    if (typeof window.__tabScrollSyncDispose === "function") window.__tabScrollSyncDispose();
  } catch (e) {}

  let frame = 0;
  // scrollY we just set from another tab; the scroll event it causes is not resent.
  let echoTop = null;

  function maxScroll() {
    const el = document.scrollingElement || document.documentElement;
    return el.scrollHeight - el.clientHeight;
  }

  function send() {
    frame = 0;
    const max = maxScroll();
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    try {
      chrome.runtime.sendMessage({ type: "scroll-update", ratio: ratio }).catch(function () {});
    } catch (e) {
      dispose();
    }
  }

  function onScroll() {
    if (echoTop !== null) {
      // The browser may round the position, so the echo can land 1px off.
      const isEcho = Math.abs(window.scrollY - echoTop) <= 1;
      echoTop = null;
      if (isEcho) return;
    }
    if (!frame) frame = requestAnimationFrame(send);
  }

  function applyRatio(r) {
    if (typeof r !== "number" || !isFinite(r)) return;
    const target = Math.round(Math.min(1, Math.max(0, r)) * maxScroll());
    if (Math.abs(window.scrollY - target) < 2) return;
    echoTop = target;
    // "instant" overrides CSS smooth scrolling, whose in-between positions would
    // look like user scrolls and be sent back.
    window.scrollTo({ top: target, behavior: "instant" });
  }

  function onMessage(msg) {
    if (msg.type === "apply-scroll") applyRatio(msg.ratio);
    else if (msg.type === "sync-stop") dispose();
  }

  function dispose() {
    window.removeEventListener("scroll", onScroll);
    cancelAnimationFrame(frame);
    try {
      chrome.runtime.onMessage.removeListener(onMessage);
    } catch (e) {}
    if (window.__tabScrollSyncDispose === dispose) delete window.__tabScrollSyncDispose;
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  chrome.runtime.onMessage.addListener(onMessage);
  window.__tabScrollSyncDispose = dispose;
})();

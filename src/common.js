"use strict";

// Shared by the background and the popup.

const ALL_SITES = ["http://*/*", "https://*/*"];

function noop() {}

function isEligible(url) {
  return /^https?:/.test(url || "");
}

// Site-access match pattern for a tab's site. Match patterns ignore ports.
function sitePattern(url) {
  const u = new URL(url);
  return u.protocol + "//" + u.hostname + "/*";
}

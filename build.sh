#!/usr/bin/env bash
# Build dist/<browser>/ and dist/tab-scroll-sync-<browser>-<version>.zip for each browser.
# The manifest is manifest/base.json deep-merged with manifest/<browser>.json.
# Zips are reproducible: fixed file times (SOURCE_DATE_EPOCH, default the last
# commit time), fixed file modes, sorted entries, no extra attributes.
# Needs GNU coreutils (cp --parents, touch -d @N), jq and zip.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
dist="$root/dist"
version=$(jq -r .version "$root/manifest/base.json")
epoch=${SOURCE_DATE_EPOCH:-$(git -C "$root" log -1 --format=%ct 2>/dev/null || echo 315532800)}

jq empty "$root"/manifest/*.json "$root"/src/_locales/*/messages.json

rm -rf -- "${dist:?}"
for browser in chrome firefox; do
  out="$dist/$browser"
  mkdir -p "$out"
  # Copy src without dotfiles such as editor swap files.
  (cd "$root/src" && find . -type f ! -name '.*' -exec cp --parents {} "$out/" \;)
  jq -s '.[0] * .[1]' "$root/manifest/base.json" "$root/manifest/$browser.json" > "$out/manifest.json"
  find "$out" -type f -exec chmod 644 {} + -exec touch -d "@$epoch" {} +
  zip_path="$dist/tab-scroll-sync-$browser-$version.zip"
  (cd "$out" && find . -type f | LC_ALL=C sort | TZ=UTC zip -qX -D "$zip_path" -@)
  echo "built $zip_path"
done

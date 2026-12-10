#!/usr/bin/env bash
# Build dist/<browser>/ and dist/tab-scroll-sync-<browser>-<version>.zip for each browser.
# The manifest is manifest/base.json deep-merged with manifest/<browser>.json.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
dist="$root/dist"
version=$(jq -r .version "$root/manifest/base.json")

jq empty "$root"/manifest/*.json "$root"/src/_locales/*/messages.json

rm -rf -- "${dist:?}"
for browser in chrome firefox; do
  out="$dist/$browser"
  mkdir -p "$out"
  # Copy src without dotfiles such as editor swap files.
  (cd "$root/src" && find . -type f ! -name '.*' -exec cp --parents {} "$out/" \;)
  jq -s '.[0] * .[1]' "$root/manifest/base.json" "$root/manifest/$browser.json" > "$out/manifest.json"
  zip_path="$dist/tab-scroll-sync-$browser-$version.zip"
  (cd "$out" && zip -qrX "$zip_path" .)
  echo "built $zip_path"
done

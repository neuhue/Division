#!/usr/bin/env bash
# Install the Division panel into Cavalry and point it at this clone's cache.
#
#   scripts/install-panel.sh               install (safe to run again)
#   scripts/install-panel.sh --dry-run     show what would happen, change nothing
#   scripts/install-panel.sh --cache DIR   use a different cache folder
#   scripts/install-panel.sh --help
#
# What it does:
#   1. Copies cavalry-panel/Division.js into Cavalry's Scripts folder.
#   2. Writes Division_assets/settings.json next to it, saying where the cache is.
# It never touches your compositions or anything else in the Scripts folder.

set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cache="${DIVISION_CACHE:-$repo/cache}"
scripts_dir="${CAVALRY_SCRIPTS_DIR:-$HOME/Library/Application Support/Cavalry/Scripts}"
dry_run=0

usage() { sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry_run=1 ;;
    --cache) [ $# -ge 2 ] || { echo "--cache needs a folder" >&2; exit 2; }; cache="$2"; shift ;;
    --scripts-dir) [ $# -ge 2 ] || { echo "--scripts-dir needs a folder" >&2; exit 2; }; scripts_dir="$2"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)" >&2; exit 2 ;;
  esac
  shift
done

src="$repo/cavalry-panel/Division.js"
[ -f "$src" ] || { echo "Can't find $src. Run this from a Division clone." >&2; exit 1; }

# Make the cache path absolute, so the panel finds it from anywhere.
case "$cache" in
  /*) ;;
  *) cache="$PWD/$cache" ;;
esac

# JSON-escape backslashes and double quotes in the path.
json_cache=$(printf '%s' "$cache" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')
settings="{
  \"cache\": \"$json_cache\"
}"

assets="$scripts_dir/Division_assets"

echo "Division panel install"
echo "  panel:    $src"
echo "  into:     $scripts_dir/Division.js"
echo "  settings: $assets/settings.json"
echo "  cache:    $cache"

if [ ! -d "$(dirname "$scripts_dir")" ]; then
  echo "Note: $(dirname "$scripts_dir") doesn't exist yet. Is Cavalry installed? Creating it anyway."
fi
if [ ! -d "$cache" ]; then
  echo "Note: the cache folder doesn't exist yet. The bridge creates it on your first export."
fi

if [ "$dry_run" -eq 1 ]; then
  echo "Dry run: nothing changed."
  exit 0
fi

mkdir -p "$assets"
cp "$src" "$scripts_dir/Division.js"
printf '%s\n' "$settings" > "$assets/settings.json.tmp"
mv "$assets/settings.json.tmp" "$assets/settings.json"

echo "Done. In Cavalry: Window > Scripts > Division (or click Refresh if it's already open)."

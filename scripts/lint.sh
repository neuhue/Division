#!/usr/bin/env bash
# Repo hygiene checks. CI runs this; you can too: scripts/lint.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
fail=0

echo "== Syntax (node --check)"
while IFS= read -r f; do
  node --check "$f" || fail=1
done < <(git ls-files '*.js' '*.mjs')
# The plugin UI's inline script
tmpdir="$(mktemp -d "${TMPDIR:-/tmp}/division-lint.XXXXXX")"
sed -n '/<script>/,/<\/script>/p' figma-plugin/ui.html | sed '1d;$d' > "$tmpdir/ui.js"
node --check "$tmpdir/ui.js" || fail=1
rm -rf "$tmpdir"

echo "== JSON files parse"
while IFS= read -r f; do
  node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$f" || { echo "Invalid JSON: $f"; fail=1; }
done < <(git ls-files '*.json')

echo "== No absolute user paths"
if git grep -nE '(/Users/|/home/)[A-Za-z0-9._-]+|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+' -- . ':!scripts/lint.sh' | grep -v '<USERNAME>'; then
  echo "Found absolute user paths above. Use ~, a setting, or a path relative to the repo."; fail=1
fi

echo "== Nothing from cache/ or secrets committed"
if git ls-files | grep -E '^cache/|bridge-token|(^|/)settings\.json$|\.env$'; then
  echo "These files must not be committed (see .gitignore)."; fail=1
fi

echo "== Shell scripts (shellcheck)"
if command -v shellcheck >/dev/null; then
  git ls-files '*.sh' | xargs shellcheck || fail=1
else
  echo "shellcheck not installed; skipped (CI runs it)."
fi

if [ "$fail" -ne 0 ]; then echo "Lint failed."; exit 1; fi
echo "Lint passed."

#!/usr/bin/env bash
# Creates the tag and the GitHub release of a version, with .github/releases/<version>.md as the notes, or its section of CHANGELOG.md.
# Usage: release.sh <version> <dist-tag>
set -euo pipefail

VERSION="$1"
DIST_TAG="$2"

if gh release view "v$VERSION" >/dev/null 2>&1; then
  echo "The release v$VERSION already exists"
  exit 0
fi

# A beta uses the notes of its final version.
FILE=".github/releases/${VERSION%%-*}.md"
if [ -f "$FILE" ]; then NOTES="$(cat "$FILE")"; else NOTES="$(awk -v version="${VERSION%%-*}" '/^## /{ found = $2 == version; next } found' CHANGELOG.md)"; fi

OPTIONS=(--latest)
if [ "$DIST_TAG" != latest ]; then
  OPTIONS=(--prerelease)
  NOTES="This is a test version. Install it with \`npm install url-ast@$DIST_TAG\`."$'\n\n'"$NOTES"
fi
# npm already has the version here, so a missing section must not stop the release.
if [ -n "$NOTES" ]; then OPTIONS+=(--notes "$NOTES"); else OPTIONS+=(--generate-notes); fi

gh release create "v$VERSION" --target "$(git rev-parse HEAD)" --title "v$VERSION" "${OPTIONS[@]}"

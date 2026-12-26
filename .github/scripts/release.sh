#!/usr/bin/env bash
# Creates the tag and the GitHub release of a version, with its section of CHANGELOG.md as the notes.
# Usage: release.sh <version> <dist-tag>
set -euo pipefail

VERSION="$1"
DIST_TAG="$2"

if gh release view "v$VERSION" >/dev/null 2>&1; then
  echo "The release v$VERSION already exists"
  exit 0
fi

# A beta uses the section of its final version.
NOTES="$(awk -v version="${VERSION%%-*}" '/^## /{ found = $2 == version; next } found' CHANGELOG.md)"

OPTIONS=(--latest)
[ "$DIST_TAG" = latest ] || OPTIONS=(--prerelease)
# npm already has the version here, so a missing section must not stop the release.
if [ -n "$NOTES" ]; then OPTIONS+=(--notes "$NOTES"); else OPTIONS+=(--generate-notes); fi

gh release create "v$VERSION" --target "$(git rev-parse HEAD)" --title "v$VERSION" "${OPTIONS[@]}"

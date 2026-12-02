#!/usr/bin/env bash
# Prints the npm dist-tag for a version: "latest" for a release, and the prerelease name
# ("beta" for 2.1.0-beta.0) or "next" when the prerelease has no name (2.1.0-0).
set -euo pipefail

version="${1:?usage: dist-tag.sh <version>}"
version="${version%%+*}"

if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
  echo "Not a SemVer version: $version" >&2
  exit 1
fi

if [[ "$version" != *-* ]]; then
  echo latest
  exit 0
fi

prerelease="${version#*-}"
name="${prerelease%%.*}"

if [[ "$name" =~ ^[a-z]+$ && "$name" != latest ]]; then
  echo "$name"
else
  echo next
fi

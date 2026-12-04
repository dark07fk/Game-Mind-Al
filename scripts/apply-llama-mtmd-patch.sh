#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SUBMODULE_DIR="$ROOT_DIR/llama.cpp"
PATCH_FILE="$ROOT_DIR/patches/llama-android-mtmd.patch"
EXPECTED_REV="d4adfb478e8f217a971686ed37a8cedd7c9cc7dd"

if [[ ! -d "$SUBMODULE_DIR/.git" && ! -f "$SUBMODULE_DIR/.git" ]]; then
  echo "llama.cpp submodule is missing; initialize submodules first." >&2
  exit 2
fi

actual_rev="$(git -C "$SUBMODULE_DIR" rev-parse HEAD)"
if [[ "$actual_rev" != "$EXPECTED_REV" ]]; then
  echo "Unexpected llama.cpp revision: $actual_rev (expected $EXPECTED_REV)." >&2
  exit 3
fi

if git -C "$SUBMODULE_DIR" apply --reverse --check "$PATCH_FILE" >/dev/null 2>&1; then
  echo "llama.cpp Android mtmd patch is already applied."
  exit 0
fi

git -C "$SUBMODULE_DIR" apply --check "$PATCH_FILE"
git -C "$SUBMODULE_DIR" apply "$PATCH_FILE"
echo "Applied Android mtmd patch to pinned llama.cpp revision $EXPECTED_REV."

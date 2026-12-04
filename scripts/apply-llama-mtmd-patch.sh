#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SUBMODULE_DIR="$ROOT_DIR/llama.cpp"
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

python3 - "$SUBMODULE_DIR" <<'PY'
from pathlib import Path
import sys

root = Path(sys.argv[1])
gradle = root / "examples/llama.android/lib/build.gradle.kts"
cmake = root / "examples/llama.android/lib/src/main/cpp/CMakeLists.txt"

def ensure_line(path: Path, anchor: str, addition: str) -> None:
    text = path.read_text(encoding="utf-8")
    if addition in text:
        return
    if text.count(anchor) != 1:
        raise SystemExit(f"Expected exactly one anchor in {path}: {anchor!r}")
    path.write_text(text.replace(anchor, anchor + addition, 1), encoding="utf-8")

ensure_line(
    gradle,
    '                arguments += "-DLLAMA_BUILD_COMMON=ON"\n',
    '                arguments += "-DLLAMA_BUILD_MTMD=ON"\n',
)
ensure_line(
    cmake,
    '        ${LLAMA_SRC}/ggml/src)\n',
    '        ${LLAMA_SRC}/tools/mtmd)\n',
)
ensure_line(
    cmake,
    '        llama\n',
    '        mtmd\n',
)

# Refuse a partial or malformed result before reporting success.
g = gradle.read_text(encoding="utf-8")
c = cmake.read_text(encoding="utf-8")
required = [
    ('-DLLAMA_BUILD_MTMD=ON' in g, gradle),
    ('${LLAMA_SRC}/tools/mtmd' in c, cmake),
    ('        mtmd\n' in c, cmake),
]
if not all(ok for ok, _ in required):
    raise SystemExit("mtmd integration verification failed")
print("Applied and verified Android mtmd source edits.")
PY

echo "Android mtmd integration is ready on pinned llama.cpp revision $EXPECTED_REV."

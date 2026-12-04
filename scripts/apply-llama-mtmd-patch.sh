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

def replace_once(path: Path, old: str, new: str) -> None:
    text = path.read_text(encoding="utf-8")
    if new in text:
        return
    if text.count(old) != 1:
        raise SystemExit(f"Expected exactly one source block in {path}: {old!r}")
    path.write_text(text.replace(old, new, 1), encoding="utf-8")

replace_once(
    gradle,
    '                arguments += "-DLLAMA_BUILD_COMMON=ON"\n',
    '                arguments += "-DLLAMA_BUILD_COMMON=ON"\n'
    '                arguments += "-DLLAMA_BUILD_MTMD=ON"\n',
)
replace_once(
    cmake,
    '        ${LLAMA_SRC}/ggml/src)\n',
    '        ${LLAMA_SRC}/ggml/src\n'
    '        ${LLAMA_SRC}/tools/mtmd)\n',
)
replace_once(
    cmake,
    '        llama\n',
    '        llama\n'
    '        mtmd\n',
)

g = gradle.read_text(encoding="utf-8")
c = cmake.read_text(encoding="utf-8")
if not all((
    '-DLLAMA_BUILD_MTMD=ON' in g,
    '        ${LLAMA_SRC}/ggml/src\n        ${LLAMA_SRC}/tools/mtmd)' in c,
    '        llama\n        mtmd\n' in c,
)):
    raise SystemExit("mtmd integration verification failed")
print("Applied and verified Android mtmd source edits.")
PY

echo "Android mtmd integration is ready on pinned llama.cpp revision $EXPECTED_REV."

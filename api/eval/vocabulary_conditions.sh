#!/bin/bash
cd "$(dirname "$0")/.." || exit 1
BASE=()
VOCAB=()
for code in "$@"; do
  BASE+=("senate/senate-$code")
  VOCAB+=("senate-vocab/senate-$code")
done
run() {
  uv run python -m eval.run_llm naming "$@" 2>&1 | grep -v "^\[llm\]"
}
run "${VOCAB[@]}" --strategies direct
run "${VOCAB[@]}" --strategies direct --tag cand --candidates
run "${BASE[@]}" --strategies direct --tag cand --candidates

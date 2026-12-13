#!/bin/bash
cd "$(dirname "$0")/.." || exit 1
RUNS=()
VOCAB_RUNS=()
CSV=""
for code in "$@"; do
  RUNS+=("senate/senate-$code")
  VOCAB_RUNS+=("senate-vocab/senate-$code")
  CSV="$CSV${CSV:+,}senate/senate-$code"
done
step() {
  echo "=== $1 $(date +%H:%M)"
}
quiet() {
  "$@" 2>&1 | grep -v "^\[llm\]" | grep -v "Loading weights\|LOAD REPORT\|UNEXPECTED\|^Key \|^---\|^Notes\|can be ignored\|cls\.\|^\s*$"
}
step gold
quiet uv run python -m eval.senate gold "$@"
step participants
quiet uv run python -m eval.participants "${RUNS[@]}"
step naming
quiet uv run python -m eval.run_llm naming "${RUNS[@]}" --strategies direct,extraction,rules
step summaries
quiet uv run python -m eval.run_llm summaries "${RUNS[@]}"
step attribution
quiet uv run python -m eval.run_llm attribution "${RUNS[@]}"
step vocabulary
modal run experiments_modal.py::vocabulary --runs "$CSV" 2>&1 | grep -E "transcribed|Error"
for code in "$@"; do
  cp "runs/senate/senate-$code/gold.json" "runs/senate-vocab/senate-$code/gold.json"
done
quiet uv run python -m eval.run_llm naming "${VOCAB_RUNS[@]}" --strategies direct
step models
quiet bash eval/model_comparison.sh "${RUNS[@]}"
step judge
quiet uv run python -m eval.run_llm judge "${RUNS[@]}"
step finished

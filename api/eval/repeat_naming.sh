#!/bin/bash
cd "$(dirname "$0")/.." || exit 1
for repetition in 1 2 3; do
  uv run python -m eval.run_llm naming "$@" --strategies direct --tag "rep$repetition" 2>&1 | grep -v "^\[llm\]"
done

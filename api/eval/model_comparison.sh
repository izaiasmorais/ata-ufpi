#!/bin/bash
cd "$(dirname "$0")/.." || exit 1
MODELS=(
  "openai/gpt-oss-20b gptoss20b"
  "google/gemma-4-31b-it gemma4"
  "qwen/qwen3-235b-a22b-2507 qwen3"
  "meta-llama/llama-4-maverick llama4"
)
for entry in "${MODELS[@]}"; do
  read -r model tag <<< "$entry"
  uv run python -m eval.run_llm naming "$@" --strategies direct --model "$model" --tag "$tag" 2>&1 | grep -v "^\[llm\]"
done

#!/bin/bash
cd "$(dirname "$0")/.." || exit 1
CODES="15003 14993 15011 15008 13653 15026 15024 14969 15067 15029 15042 15064 15053 15038 15103"
BASE=()
VOCAB=()
for code in $CODES; do
  BASE+=("senate/senate-$code")
  VOCAB+=("senate-vocab/senate-$code")
done
for strategy in direct extraction rules direct-gptoss20b direct-gemma4 direct-qwen3 direct-llama4; do
  uv run python -m eval.error_taxonomy "$strategy" "${BASE[@]}" | grep TOTAL
done
uv run python -m eval.error_taxonomy direct "${VOCAB[@]}" | grep TOTAL

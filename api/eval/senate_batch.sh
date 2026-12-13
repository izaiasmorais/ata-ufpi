#!/bin/bash
set -e
API_DIR="$(cd "$(dirname "$0")/.." && pwd)"
STAGING="$API_DIR/../../dados/senado"
mkdir -p "$STAGING"
cd "$API_DIR"
for code in "$@"; do
  if [ ! -f "runs/senate/senate-$code/input.wav" ]; then
    uv run python -m eval.senate build "$code"
  fi
  if [ ! -f "$STAGING/senate-$code.m4a" ]; then
    ffmpeg -y -loglevel error -i "runs/senate/senate-$code/input.wav" -ac 1 -ar 16000 -c:a aac -b:a 48k "$STAGING/senate-$code.m4a"
  fi
done
modal run experiments_modal.py::meetings --folder "$STAGING" --group senate

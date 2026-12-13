import json
import os
import re
import sys
import time

import httpx

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
GENERATOR_MODEL = os.environ.get("ATA_GENERATOR_MODEL", "deepseek/deepseek-v4.1-flash-1017")
JUDGE_MODEL = os.environ.get("ATA_JUDGE_MODEL", "z-ai/glm-5.3")

JsonObject = dict[str, object]


class LlmError(RuntimeError):
    pass


def parse_json(content: str | None) -> JsonObject:
    if not content:
        raise LlmError("empty response content")
    cleaned = content.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", cleaned, re.DOTALL)
    if fenced:
        cleaned = fenced.group(1).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1:
        raise LlmError(f"no JSON object in response: {content[:200]}")
    return json.loads(cleaned[start : end + 1])


def chat_json(
    system: str,
    user: str,
    model: str = GENERATOR_MODEL,
    temperature: float = 0.0,
    max_tokens: int = 16000,
    attempts: int = 4,
    reasoning_effort: str | None = "low",
) -> JsonObject:
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        raise LlmError("OPENROUTER_API_KEY is not set")
    payload: dict[str, object] = {
        "model": model,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }
    if reasoning_effort:
        payload["reasoning"] = {"effort": reasoning_effort, "exclude": True}
    headers = {"Authorization": f"Bearer {api_key}", "X-Title": "ATA"}
    last_error: Exception | None = None
    for attempt in range(attempts):
        try:
            response = httpx.post(OPENROUTER_URL, json=payload, headers=headers, timeout=600)
            response.raise_for_status()
            body = response.json()
            usage = body.get("usage", {})
            print(
                f"[llm] {model} in={usage.get('prompt_tokens')} out={usage.get('completion_tokens')}",
                file=sys.stderr,
            )
            return parse_json(body["choices"][0]["message"]["content"])
        except (httpx.HTTPError, LlmError, json.JSONDecodeError, KeyError) as error:
            last_error = error
            time.sleep(2 ** attempt)
    raise LlmError(f"LLM call failed after {attempts} attempts: {last_error}")

import json
import re
from typing import TypeVar

from pydantic import BaseModel, ValidationError

from resume_api.services.ai.base import LLMError, LLMProvider

T = TypeVar("T", bound=BaseModel)

_FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL)


def _strip_code_fence(text: str) -> str:
    match = _FENCE_RE.search(text)
    if match:
        return match.group(1)
    return text


def _extract_json_object(text: str) -> str:
    text = _strip_code_fence(text).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end < start:
        start_arr, end_arr = text.find("["), text.rfind("]")
        if start_arr != -1 and end_arr != -1 and end_arr > start_arr:
            return text[start_arr : end_arr + 1]
        raise LLMError("No JSON object found in model response")
    return text[start : end + 1]


async def complete_structured(
    provider: LLMProvider,
    system_prompt: str,
    user_prompt: str,
    schema: type[T],
    max_attempts: int = 2,
) -> T:
    """Call the provider and parse+validate its output against `schema`, retrying once with
    an error-correction nudge if the model returns malformed or non-conforming JSON."""

    last_error: Exception | None = None
    current_user_prompt = user_prompt

    for attempt in range(max_attempts):
        raw = await provider.complete(system_prompt, current_user_prompt)
        try:
            json_text = _extract_json_object(raw)
            data = json.loads(json_text)
            return schema.model_validate(data)
        except (json.JSONDecodeError, ValidationError, LLMError) as exc:
            last_error = exc
            current_user_prompt = (
                f"{user_prompt}\n\n"
                f"Your previous response could not be parsed/validated ({exc}). "
                "Return ONLY a single valid JSON object matching the required schema, "
                "with no commentary and no markdown code fences."
            )

    raise LLMError(f"Model did not return valid structured output after {max_attempts} attempts: {last_error}")

from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential

from resume_api.core.config import Settings
from resume_api.services.ai.base import LLMError, LLMProvider


class OpenAIProvider(LLMProvider):
    """Works for both OpenAI proper and any OpenAI-compatible endpoint (local models,
    LM Studio, vLLM, etc.) via `openai_base_url`."""

    def __init__(self, settings: Settings):
        if not settings.openai_api_key and not settings.openai_base_url:
            raise LLMError("OPENAI_API_KEY is not configured")
        self._client = AsyncOpenAI(
            api_key=settings.openai_api_key or "not-needed-for-local",
            base_url=settings.openai_base_url or None,
            timeout=settings.ai_request_timeout_seconds,
        )
        self._model = settings.openai_model

    @retry(wait=wait_exponential(multiplier=1, min=1, max=8), stop=stop_after_attempt(3))
    async def complete(self, system_prompt: str, user_prompt: str) -> str:
        try:
            response = await self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.2,
            )
        except Exception as exc:
            raise LLMError(f"OpenAI request failed: {exc}") from exc
        content = response.choices[0].message.content
        if not content:
            raise LLMError("OpenAI returned an empty response")
        return content

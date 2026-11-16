from anthropic import AsyncAnthropic
from tenacity import retry, stop_after_attempt, wait_exponential

from resume_api.core.config import Settings
from resume_api.services.ai.base import LLMError, LLMProvider


class AnthropicProvider(LLMProvider):
    def __init__(self, settings: Settings):
        if not settings.anthropic_api_key:
            raise LLMError("ANTHROPIC_API_KEY is not configured")
        self._client = AsyncAnthropic(
            api_key=settings.anthropic_api_key,
            timeout=settings.ai_request_timeout_seconds,
        )
        self._model = settings.anthropic_model

    @retry(wait=wait_exponential(multiplier=1, min=1, max=8), stop=stop_after_attempt(3))
    async def complete(self, system_prompt: str, user_prompt: str) -> str:
        try:
            response = await self._client.messages.create(
                model=self._model,
                max_tokens=4096,
                temperature=0.2,
                system=system_prompt,
                messages=[{"role": "user", "content": user_prompt}],
            )
        except Exception as exc:
            raise LLMError(f"Anthropic request failed: {exc}") from exc

        text_parts = [block.text for block in response.content if getattr(block, "type", "") == "text"]
        content = "".join(text_parts)
        if not content:
            raise LLMError("Anthropic returned an empty response")
        return content

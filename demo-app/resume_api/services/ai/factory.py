from resume_api.core.config import Settings, get_settings
from resume_api.services.ai.base import LLMError, LLMProvider


def get_provider(settings: Settings | None = None) -> LLMProvider:
    settings = settings or get_settings()
    provider = settings.ai_provider.lower()

    if provider in ("openai", "local"):
        from resume_api.services.ai.openai_provider import OpenAIProvider

        return OpenAIProvider(settings)
    if provider == "anthropic":
        from resume_api.services.ai.anthropic_provider import AnthropicProvider

        return AnthropicProvider(settings)
    if provider == "mock":
        from resume_api.services.ai.mock_provider import MockProvider

        return MockProvider()

    raise LLMError(f"Unknown AI_PROVIDER '{settings.ai_provider}'. Use openai, anthropic, local, or mock.")

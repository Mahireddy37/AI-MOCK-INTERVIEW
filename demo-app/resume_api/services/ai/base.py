from abc import ABC, abstractmethod


class LLMProvider(ABC):
    """Provider-agnostic interface. Business logic only ever talks to this, never to a
    specific vendor SDK, so swapping providers is a config change, not a code change."""

    @abstractmethod
    async def complete(self, system_prompt: str, user_prompt: str) -> str:
        """Return the raw text completion for a single-turn system+user prompt."""
        raise NotImplementedError


class LLMError(Exception):
    pass

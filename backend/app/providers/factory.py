from app.core.config import Settings, settings
from app.providers.base import ChatProvider
from app.providers.mock import MockChatProvider
from app.providers.ollama_provider import OllamaChatProvider
from app.providers.openai_compatible import OpenAICompatibleChatProvider


def create_chat_provider(configuration: Settings | None = None) -> ChatProvider:
    config = configuration or settings
    if config.llm_provider == "mock":
        return MockChatProvider()

    if config.llm_provider == "ollama":
        return OllamaChatProvider(
            base_url=config.ollama_base_url,
            model=config.ollama_model,
            temperature=config.llm_temperature,
            timeout_seconds=config.llm_timeout_seconds,
            max_context_messages=config.llm_max_context_messages,
            max_context_characters=config.llm_max_context_characters,
            max_completion_tokens=config.llm_max_completion_tokens,
        )

    api_key = config.llm_api_key.get_secret_value() if config.llm_api_key else ""
    if not api_key.strip():
        raise ValueError("LLM_API_KEY is required when LLM_PROVIDER=openai_compatible.")

    return OpenAICompatibleChatProvider(
        api_key=api_key,
        base_url=config.llm_base_url,
        model=config.llm_model,
        temperature=config.llm_temperature,
        timeout_seconds=config.llm_timeout_seconds,
        max_context_messages=config.llm_max_context_messages,
        max_context_characters=config.llm_max_context_characters,
        max_retries=config.llm_max_retries,
        max_completion_tokens=config.llm_max_completion_tokens,
    )

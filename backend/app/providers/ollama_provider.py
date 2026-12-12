from urllib.parse import urlsplit

import httpx
from ollama import Client, ResponseError
from pydantic import ValidationError

from app.providers.base import (
    DEFAULT_SYSTEM_PROMPT,
    ChatProviderError,
    ChatTurn,
    bounded_context_messages,
)


class OllamaChatProvider:
    name = "ollama"

    def __init__(
        self,
        *,
        base_url: str,
        model: str,
        temperature: float,
        timeout_seconds: float,
        max_context_messages: int,
        max_context_characters: int,
        max_completion_tokens: int,
        client: Client | None = None,
    ) -> None:
        parsed_url = urlsplit(base_url)
        if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
            raise ValueError("OLLAMA_BASE_URL must be an absolute HTTP or HTTPS URL.")
        if parsed_url.query or parsed_url.fragment or parsed_url.username or parsed_url.password:
            raise ValueError("OLLAMA_BASE_URL cannot contain credentials, a query, or a fragment.")
        if not model.strip():
            raise ValueError("OLLAMA_MODEL cannot be empty.")
        if not 0.0 <= temperature <= 2.0:
            raise ValueError("LLM_TEMPERATURE must be between 0 and 2.")
        if timeout_seconds <= 0:
            raise ValueError("LLM_TIMEOUT_SECONDS must be greater than 0.")
        if max_context_messages < 1 or max_context_characters < 1:
            raise ValueError("LLM context limits must be greater than 0.")
        if max_completion_tokens < 1:
            raise ValueError("LLM_MAX_COMPLETION_TOKENS must be greater than 0.")

        self.model = model.strip()
        self.temperature = temperature
        self.timeout_seconds = timeout_seconds
        self.max_context_messages = max_context_messages
        self.max_context_characters = max_context_characters
        self.max_completion_tokens = max_completion_tokens
        self._client = client or Client(host=base_url.rstrip("/"), timeout=timeout_seconds)

    def generate(self, prompt: str, context: list[ChatTurn]) -> str:
        messages = [{"role": "system", "content": DEFAULT_SYSTEM_PROMPT}]
        messages.extend(
            bounded_context_messages(
                context,
                max_messages=self.max_context_messages,
                max_characters=self.max_context_characters,
            )
        )
        messages.append({"role": "user", "content": prompt})

        try:
            response = self._client.chat(
                model=self.model,
                messages=messages,
                stream=False,
                options={
                    "temperature": self.temperature,
                    "num_predict": self.max_completion_tokens,
                },
            )
        except httpx.TimeoutException:
            raise ChatProviderError(
                "Ollama request timed out. Increase LLM_TIMEOUT_SECONDS or try a smaller model.",
                status_code=504,
            ) from None
        except ConnectionError:
            raise ChatProviderError(
                "Cannot connect to Ollama. Start Ollama and verify OLLAMA_BASE_URL.",
                status_code=503,
                retryable=True,
            ) from None
        except httpx.TransportError:
            raise ChatProviderError(
                "Ollama is unavailable. Verify that the local service is running.",
                status_code=503,
                retryable=True,
            ) from None
        except ResponseError as error:
            if error.status_code == 404:
                raise ChatProviderError(
                    f"Ollama model '{self.model}' was not found. Run `ollama pull {self.model}`.",
                    status_code=404,
                ) from None
            if error.status_code == 429:
                raise ChatProviderError(
                    "Ollama is busy or rate-limiting requests. Wait and try again.",
                    status_code=429,
                    retryable=True,
                ) from None
            raise ChatProviderError(
                f"Ollama returned HTTP {error.status_code}. Check OLLAMA_BASE_URL and model configuration.",
                status_code=error.status_code,
            ) from None
        except (ValidationError, TypeError, ValueError):
            raise ChatProviderError("Ollama returned a malformed response.") from None

        try:
            content = response.message.content
        except (AttributeError, TypeError):
            raise ChatProviderError("Ollama returned a malformed response.") from None
        if not isinstance(content, str) or not content.strip():
            raise ChatProviderError("Ollama returned an empty response.")
        return content.strip()

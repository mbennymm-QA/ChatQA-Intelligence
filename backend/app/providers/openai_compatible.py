import json
import socket
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from app.providers.base import (
    DEFAULT_SYSTEM_PROMPT,
    ChatProviderError,
    ChatTurn,
    bounded_context_messages,
)


class OpenAICompatibleChatProvider:
    name = "openai-compatible"
    _max_retry_after_seconds = 8.0
    _max_backoff_seconds = 4.0
    system_prompt = DEFAULT_SYSTEM_PROMPT

    def __init__(
        self,
        *,
        api_key: str,
        base_url: str,
        model: str,
        temperature: float,
        timeout_seconds: float,
        max_context_messages: int,
        max_context_characters: int,
        max_retries: int = 2,
        max_completion_tokens: int = 1024,
        api_key_env: str = "LLM_API_KEY",
        provider_name: str = "openai-compatible",
        provider_display_name: str = "The AI provider",
    ) -> None:
        parsed_url = urlsplit(base_url)
        if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
            raise ValueError("LLM_BASE_URL must be an absolute HTTP or HTTPS URL.")
        if parsed_url.query or parsed_url.fragment:
            raise ValueError("LLM_BASE_URL cannot contain a query string or fragment.")
        if not api_key.strip():
            raise ValueError(f"{api_key_env} is required for the configured provider.")
        if not model.strip():
            raise ValueError("LLM_MODEL cannot be empty.")
        if not 0.0 <= temperature <= 2.0:
            raise ValueError("LLM_TEMPERATURE must be between 0 and 2.")
        if timeout_seconds <= 0:
            raise ValueError("LLM_TIMEOUT_SECONDS must be greater than 0.")
        if max_context_messages < 1 or max_context_characters < 1:
            raise ValueError("LLM context limits must be greater than 0.")
        if not 0 <= max_retries <= 5:
            raise ValueError("LLM_MAX_RETRIES must be between 0 and 5.")
        if not 1 <= max_completion_tokens <= 65_536:
            raise ValueError("LLM_MAX_COMPLETION_TOKENS must be between 1 and 65536.")

        self.api_key = api_key.strip()
        self.endpoint = f"{base_url.rstrip('/')}/chat/completions"
        self.model = model.strip()
        self.name = provider_name
        self.provider_display_name = provider_display_name
        self.api_key_env = api_key_env
        self.temperature = temperature
        self.timeout_seconds = timeout_seconds
        self.max_context_messages = max_context_messages
        self.max_context_characters = max_context_characters
        self.max_retries = max_retries
        self.max_completion_tokens = max_completion_tokens

    def generate(self, prompt: str, context: list[ChatTurn]) -> str:
        messages = [{"role": "system", "content": self.system_prompt}]
        messages.extend(
            bounded_context_messages(
                context,
                max_messages=self.max_context_messages,
                max_characters=self.max_context_characters,
            )
        )
        messages.append({"role": "user", "content": prompt})

        for attempt in range(self.max_retries + 1):
            try:
                return self._request(messages)
            except ChatProviderError as error:
                if not error.retryable or attempt == self.max_retries:
                    raise
                retry_delay = self._retry_delay(error.retry_after, attempt)
                if retry_delay is None:
                    raise
                time.sleep(retry_delay)

        raise RuntimeError("LLM retry loop exited unexpectedly.")

    def _request(self, messages: list[dict[str, str]]) -> str:
        body = json.dumps(
            {
                "model": self.model,
                "messages": messages,
                "temperature": self.temperature,
                "max_completion_tokens": self.max_completion_tokens,
            }
        ).encode("utf-8")
        request = Request(
            self.endpoint,
            data=body,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urlopen(request, timeout=self.timeout_seconds) as response:
                response_body = response.read()
        except HTTPError as error:
            retry_after = error.headers.get("Retry-After") if error.headers else None
            if retry_after and any(character in retry_after for character in "\r\n"):
                retry_after = None
            error.close()
            if error.code == 401:
                raise ChatProviderError(
                    f"{self.provider_display_name} rejected the API key. "
                    f"Verify {self.api_key_env} is active and correct.",
                    status_code=401,
                ) from None
            if error.code == 403:
                raise ChatProviderError(
                    f"{self.provider_display_name} denied access for this key or account. "
                    "Verify account, organization, and model permissions.",
                    status_code=403,
                ) from None
            if error.code == 429:
                raise ChatProviderError(
                    f"{self.provider_display_name} rate limit or usage quota reached. "
                    "Please wait for the quota to reset before retrying.",
                    status_code=429,
                    retry_after=retry_after,
                    retryable=True,
                ) from None
            if error.code >= 500:
                raise ChatProviderError(
                    f"{self.provider_display_name} is temporarily unavailable. Please try again.",
                    status_code=error.code,
                    retryable=True,
                ) from None
            raise ChatProviderError(
                f"{self.provider_display_name} rejected the request. "
                "Check the configured model and provider settings.",
                status_code=error.code,
            ) from None
        except (TimeoutError, socket.timeout):
            raise ChatProviderError(
                f"{self.provider_display_name} timed out. Please try again.",
                status_code=504,
                retryable=True,
            ) from None
        except URLError as error:
            if isinstance(error.reason, (TimeoutError, socket.timeout)):
                raise ChatProviderError(
                    f"{self.provider_display_name} timed out. Please try again.",
                    status_code=504,
                    retryable=True,
                ) from None
            raise ChatProviderError(
                f"Could not connect to {self.provider_display_name}. Please try again.",
                retryable=True,
            ) from None
        except OSError:
            raise ChatProviderError(
                f"Could not connect to {self.provider_display_name}. Please try again.",
                retryable=True,
            ) from None

        try:
            result = json.loads(response_body.decode("utf-8"))
            content = result["choices"][0]["message"]["content"]
        except (UnicodeDecodeError, json.JSONDecodeError, KeyError, IndexError, TypeError):
            raise ChatProviderError(
                f"{self.provider_display_name} returned an invalid response."
            ) from None
        if not isinstance(content, str) or not content.strip():
            raise ChatProviderError(f"{self.provider_display_name} returned an empty response.")
        return content.strip()

    def _retry_delay(self, retry_after: str | None, attempt: int) -> float | None:
        if retry_after is not None:
            try:
                delay = float(retry_after)
            except ValueError:
                return None
            if not 0 <= delay <= self._max_retry_after_seconds:
                return None
            return delay
        return min(2**attempt, self._max_backoff_seconds)

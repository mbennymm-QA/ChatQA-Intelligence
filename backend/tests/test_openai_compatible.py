import io
import json
import socket
import unittest
from email.message import Message as HTTPHeaders
from urllib.error import HTTPError, URLError
from unittest.mock import call, patch

from pydantic import SecretStr

from app.core.config import Settings
from app.providers import (
    ChatProviderError,
    ChatTurn,
    MockChatProvider,
    OpenAICompatibleChatProvider,
    create_chat_provider,
)


class FakeResponse:
    def __init__(self, body: bytes) -> None:
        self.body = body

    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, exc_type: object, exc_value: object, traceback: object) -> None:
        _ = (exc_type, exc_value, traceback)
        return None

    def read(self) -> bytes:
        return self.body


def make_provider(**overrides: object) -> OpenAICompatibleChatProvider:
    options: dict[str, object] = {
        "api_key": "test-provider-key",
        "base_url": "https://api.example.test/v1",
        "model": "test-model",
        "temperature": 0.4,
        "timeout_seconds": 5,
        "max_context_messages": 2,
        "max_context_characters": 9,
        "max_retries": 0,
        "max_completion_tokens": 1024,
    }
    options.update(overrides)
    return OpenAICompatibleChatProvider(**options)  # type: ignore[arg-type]


class OpenAICompatibleProviderTests(unittest.TestCase):
    def test_sends_configured_model_and_bounded_conversation_context(self) -> None:
        provider = make_provider()
        response = FakeResponse(
            json.dumps({"choices": [{"message": {"content": "  A useful answer.  "}}]}).encode()
        )
        context = [
            ChatTurn(role="user", content="old context"),
            ChatTurn(role="assistant", content="middle"),
            ChatTurn(role="user", content="last"),
        ]

        with patch("app.providers.openai_compatible.urlopen", return_value=response) as urlopen_mock:
            result = provider.generate("follow up", context)

        request = urlopen_mock.call_args.args[0]
        payload = json.loads(request.data)
        self.assertEqual(result, "A useful answer.")
        self.assertEqual(request.full_url, "https://api.example.test/v1/chat/completions")
        self.assertEqual(request.get_header("Authorization"), "Bearer test-provider-key")
        self.assertEqual(urlopen_mock.call_args.kwargs["timeout"], 5)
        self.assertEqual(payload["model"], "test-model")
        self.assertEqual(payload["temperature"], 0.4)
        self.assertEqual(payload["max_completion_tokens"], 1024)
        self.assertEqual(
            payload["messages"],
            [
                {"role": "system", "content": provider.system_prompt},
                {"role": "assistant", "content": "iddle"},
                {"role": "user", "content": "last"},
                {"role": "user", "content": "follow up"},
            ],
        )

    def test_maps_provider_auth_and_rate_limit_errors_without_leaking_body(self) -> None:
        cases = [
            (401, 401, "API key", None),
            (403, 403, "denied access", None),
            (429, 429, "rate limit", "4"),
            (503, 503, "temporarily unavailable", None),
        ]
        for upstream_status, expected_status, message, retry_after in cases:
            with self.subTest(upstream_status=upstream_status):
                headers = HTTPHeaders()
                if retry_after:
                    headers["Retry-After"] = retry_after
                upstream_error = HTTPError(
                    "https://api.example.test/v1/chat/completions",
                    upstream_status,
                    "upstream error",
                    headers,
                    io.BytesIO(b"private upstream response"),
                )
                with patch("app.providers.openai_compatible.urlopen", side_effect=upstream_error):
                    with self.assertRaises(ChatProviderError) as raised:
                        make_provider().generate("hello", [])

                self.assertEqual(raised.exception.status_code, expected_status)
                self.assertIn(message, str(raised.exception))
                self.assertNotIn("private upstream response", str(raised.exception))
                self.assertEqual(raised.exception.retry_after, retry_after)

    def test_maps_timeout_and_invalid_response_to_explicit_errors(self) -> None:
        with patch("app.providers.openai_compatible.urlopen", side_effect=socket.timeout()):
            with self.assertRaises(ChatProviderError) as timeout_error:
                make_provider().generate("hello", [])
        self.assertEqual(timeout_error.exception.status_code, 504)

        with patch(
            "app.providers.openai_compatible.urlopen",
            side_effect=URLError(ConnectionRefusedError("connection refused")),
        ):
            with self.assertRaises(ChatProviderError) as connection_error:
                make_provider().generate("hello", [])
        self.assertEqual(connection_error.exception.status_code, 502)
        self.assertIn("Could not connect", str(connection_error.exception))

        invalid_response = FakeResponse(b'{"choices":[]}')
        with patch("app.providers.openai_compatible.urlopen", return_value=invalid_response):
            with self.assertRaises(ChatProviderError) as response_error:
                make_provider().generate("hello", [])
        self.assertEqual(response_error.exception.status_code, 502)
        self.assertIn("invalid response", str(response_error.exception))

    def test_retries_rate_limit_then_returns_response(self) -> None:
        headers = HTTPHeaders()
        headers["Retry-After"] = "2"
        rate_limit = HTTPError(
            "https://api.example.test/v1/chat/completions",
            429,
            "rate limit",
            headers,
            io.BytesIO(),
        )
        response = FakeResponse(
            json.dumps({"choices": [{"message": {"content": "Recovered."}}]}).encode()
        )

        with (
            patch("app.providers.openai_compatible.urlopen", side_effect=[rate_limit, response]) as urlopen_mock,
            patch("app.providers.openai_compatible.time.sleep") as sleep_mock,
        ):
            result = make_provider(max_retries=2).generate("hello", [])

        self.assertEqual(result, "Recovered.")
        self.assertEqual(urlopen_mock.call_count, 2)
        sleep_mock.assert_called_once_with(2.0)

    def test_retries_transient_server_failure(self) -> None:
        unavailable = HTTPError(
            "https://api.example.test/v1/chat/completions",
            503,
            "unavailable",
            HTTPHeaders(),
            io.BytesIO(),
        )
        response = FakeResponse(
            json.dumps({"choices": [{"message": {"content": "Recovered."}}]}).encode()
        )
        with (
            patch("app.providers.openai_compatible.urlopen", side_effect=[unavailable, response]) as urlopen_mock,
            patch("app.providers.openai_compatible.time.sleep") as sleep_mock,
        ):
            result = make_provider(max_retries=2).generate("hello", [])

        self.assertEqual(result, "Recovered.")
        self.assertEqual(urlopen_mock.call_count, 2)
        sleep_mock.assert_called_once_with(1)

    def test_retries_transient_timeout_with_bounded_exponential_backoff(self) -> None:
        with (
            patch("app.providers.openai_compatible.urlopen", side_effect=socket.timeout()) as urlopen_mock,
            patch("app.providers.openai_compatible.time.sleep") as sleep_mock,
        ):
            with self.assertRaises(ChatProviderError) as raised:
                make_provider(max_retries=2).generate("hello", [])

        self.assertEqual(raised.exception.status_code, 504)
        self.assertEqual(urlopen_mock.call_count, 3)
        sleep_mock.assert_has_calls([call(1), call(2)])

    def test_does_not_retry_invalid_credentials_or_long_rate_limit_wait(self) -> None:
        auth_error = HTTPError(
            "https://api.example.test/v1/chat/completions",
            401,
            "unauthorized",
            HTTPHeaders(),
            io.BytesIO(),
        )
        with (
            patch("app.providers.openai_compatible.urlopen", side_effect=auth_error) as urlopen_mock,
            patch("app.providers.openai_compatible.time.sleep") as sleep_mock,
        ):
            with self.assertRaisesRegex(ChatProviderError, "API key"):
                make_provider(max_retries=2).generate("hello", [])
        self.assertEqual(urlopen_mock.call_count, 1)
        sleep_mock.assert_not_called()

        headers = HTTPHeaders()
        headers["Retry-After"] = "60"
        quota_error = HTTPError(
            "https://api.example.test/v1/chat/completions",
            429,
            "quota",
            headers,
            io.BytesIO(),
        )
        with (
            patch("app.providers.openai_compatible.urlopen", side_effect=quota_error) as urlopen_mock,
            patch("app.providers.openai_compatible.time.sleep") as sleep_mock,
        ):
            with self.assertRaisesRegex(ChatProviderError, "usage quota") as raised:
                make_provider(max_retries=2).generate("hello", [])
        self.assertEqual(urlopen_mock.call_count, 1)
        self.assertEqual(raised.exception.retry_after, "60")
        sleep_mock.assert_not_called()

    def test_health_returns_provider_mode_without_credentials(self) -> None:
        from app.main import health

        configuration = Settings(
            _env_file=None,
            llm_provider="ollama",
            ollama_model="llama3.2",
        )
        with patch("app.main.settings", configuration):
            with patch("app.main._env_file_loaded", return_value=True):
                status = health()

        self.assertEqual(
            status,
            {
                "status": "ok",
                "llm_provider": "ollama",
                "llm_model": "llama3.2",
                "llm_api_key_variable": None,
                "llm_api_key_present": False,
                "llm_api_key_empty": False,
                "env_file_loaded": True,
            },
        )

    def test_health_reports_empty_key_without_exposing_values(self) -> None:
        from app.main import health

        configuration = Settings(
            _env_file=None,
            llm_provider="openai_compatible",
            llm_api_key=SecretStr(""),
            llm_model="test-model",
        )
        with patch("app.main.settings", configuration):
            with patch("app.main._env_file_loaded", return_value=False):
                status = health()

        self.assertTrue(status["llm_api_key_present"])
        self.assertTrue(status["llm_api_key_empty"])
        self.assertFalse(status["env_file_loaded"])
        self.assertEqual(status["llm_api_key_variable"], "LLM_API_KEY")

    def test_factory_preserves_mock_and_compatible_providers(self) -> None:
        mock_provider = create_chat_provider(
            Settings(_env_file=None, llm_provider="mock")
        )
        self.assertIsInstance(mock_provider, MockChatProvider)
        self.assertEqual(
            mock_provider.generate("hello", []),
            mock_provider.generate("hello", []),
        )

        configured_provider = create_chat_provider(
            Settings(
                _env_file=None,
                llm_provider="openai_compatible",
                llm_api_key=SecretStr("test-provider-key"),
            )
        )
        self.assertIsInstance(configured_provider, OpenAICompatibleChatProvider)

        configuration = Settings(
            _env_file=None,
            llm_provider="openai_compatible",
            llm_api_key=SecretStr(""),
        )
        with self.assertRaisesRegex(ValueError, "LLM_API_KEY is required"):
            create_chat_provider(configuration)

    def test_factory_selects_ollama_without_an_api_key(self) -> None:
        from app.providers import OllamaChatProvider

        configuration = Settings(
            _env_file=None,
            _env_prefix="CHATQA_TEST_",
            ollama_model="llama3.2",
        )
        provider = create_chat_provider(configuration)
        self.assertIsInstance(provider, OllamaChatProvider)
        self.assertEqual(provider.model, "llama3.2")


if __name__ == "__main__":
    unittest.main()

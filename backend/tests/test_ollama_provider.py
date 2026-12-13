import json
import unittest
from collections.abc import Callable

import httpx
from ollama import Client

from app.providers import ChatProviderError, ChatTurn, OllamaChatProvider
from app.providers.base import DEFAULT_SYSTEM_PROMPT


class OllamaProviderTests(unittest.TestCase):
    def make_provider(
        self,
        handler: Callable[[httpx.Request], httpx.Response],
    ) -> OllamaChatProvider:
        client = Client(
            host="http://localhost:11434",
            timeout=1,
            transport=httpx.MockTransport(handler),
        )
        self.addCleanup(client.close)
        return OllamaChatProvider(
            base_url="http://localhost:11434",
            model="llama3.2",
            temperature=0.4,
            timeout_seconds=1,
            max_context_messages=4,
            max_context_characters=1000,
            max_completion_tokens=512,
            client=client,
        )

    @staticmethod
    def successful_response(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "model": "llama3.2",
                "created_at": "2026-01-01T00:00:00Z",
                "message": {"role": "assistant", "content": "  A local answer.  "},
                "done": True,
            },
            request=request,
        )

    def test_sends_conversation_to_local_chat_api_and_returns_content(self) -> None:
        requests: list[httpx.Request] = []

        def handler(request: httpx.Request) -> httpx.Response:
            requests.append(request)
            return self.successful_response(request)

        provider = self.make_provider(handler)
        result = provider.generate(
            "Follow up",
            [
                ChatTurn(role="user", content="Earlier question"),
                ChatTurn(role="assistant", content="Earlier answer"),
            ],
        )

        self.assertEqual(result, "A local answer.")
        self.assertEqual(len(requests), 1)
        request = requests[0]
        self.assertEqual(request.method, "POST")
        self.assertEqual(request.url.path, "/api/chat")
        payload = json.loads(request.content)
        self.assertEqual(payload["model"], "llama3.2")
        self.assertFalse(payload["stream"])
        self.assertEqual(
            payload["messages"],
            [
                {"role": "system", "content": DEFAULT_SYSTEM_PROMPT},
                {"role": "user", "content": "Earlier question"},
                {"role": "assistant", "content": "Earlier answer"},
                {"role": "user", "content": "Follow up"},
            ],
        )
        self.assertEqual(
            payload["options"],
            {"temperature": 0.4, "num_predict": 512},
        )

    def test_missing_model_preserves_status_and_suggests_pull_command(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                404,
                json={"error": "private upstream detail"},
                request=request,
            )

        with self.assertRaises(ChatProviderError) as raised:
            self.make_provider(handler).generate("Hello", [])

        self.assertEqual(raised.exception.status_code, 404)
        self.assertIn("ollama pull llama3.2", str(raised.exception))
        self.assertNotIn("private upstream detail", str(raised.exception))

    def test_rate_limit_preserves_status_with_actionable_message(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                429,
                json={"error": "private upstream detail"},
                request=request,
            )

        with self.assertRaises(ChatProviderError) as raised:
            self.make_provider(handler).generate("Hello", [])

        self.assertEqual(raised.exception.status_code, 429)
        self.assertTrue(raised.exception.retryable)
        self.assertIn("Wait and try again", str(raised.exception))
        self.assertNotIn("private upstream detail", str(raised.exception))

    def test_unexpected_api_error_preserves_status_without_returning_body(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                500,
                json={"error": "private upstream detail"},
                request=request,
            )

        with self.assertRaises(ChatProviderError) as raised:
            self.make_provider(handler).generate("Hello", [])

        self.assertEqual(raised.exception.status_code, 500)
        self.assertIn("HTTP 500", str(raised.exception))
        self.assertNotIn("private upstream detail", str(raised.exception))

    def test_unavailable_service_maps_to_retryable_error(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ConnectError("private connection detail", request=request)

        with self.assertRaises(ChatProviderError) as raised:
            self.make_provider(handler).generate("Hello", [])

        self.assertEqual(raised.exception.status_code, 503)
        self.assertTrue(raised.exception.retryable)
        self.assertIn("Start Ollama", str(raised.exception))
        self.assertNotIn("private connection detail", str(raised.exception))

    def test_timeout_maps_to_gateway_timeout(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("private timeout detail", request=request)

        with self.assertRaises(ChatProviderError) as raised:
            self.make_provider(handler).generate("Hello", [])

        self.assertEqual(raised.exception.status_code, 504)
        self.assertIn("timed out", str(raised.exception))
        self.assertNotIn("private timeout detail", str(raised.exception))

    def test_malformed_and_empty_responses_are_rejected(self) -> None:
        def malformed_handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(200, content=b"not-json", request=request)

        with self.assertRaises(ChatProviderError) as malformed:
            self.make_provider(malformed_handler).generate("Hello", [])
        self.assertEqual(malformed.exception.status_code, 502)
        self.assertIn("malformed response", str(malformed.exception))

        def empty_handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json={
                    "model": "llama3.2",
                    "created_at": "2026-01-01T00:00:00Z",
                    "message": {"role": "assistant", "content": "  "},
                    "done": True,
                },
                request=request,
            )

        with self.assertRaises(ChatProviderError) as empty:
            self.make_provider(empty_handler).generate("Hello", [])
        self.assertEqual(empty.exception.status_code, 502)
        self.assertIn("empty response", str(empty.exception))

    def test_invalid_base_url_and_empty_model_are_rejected(self) -> None:
        options = {
            "base_url": "http://localhost:11434",
            "model": "llama3.2",
            "temperature": 0.4,
            "timeout_seconds": 1,
            "max_context_messages": 4,
            "max_context_characters": 1000,
            "max_completion_tokens": 512,
        }
        with self.assertRaisesRegex(ValueError, "absolute HTTP or HTTPS URL"):
            OllamaChatProvider(**{**options, "base_url": "localhost:11434"})
        with self.assertRaisesRegex(ValueError, "OLLAMA_MODEL cannot be empty"):
            OllamaChatProvider(**{**options, "model": "  "})


if __name__ == "__main__":
    unittest.main()

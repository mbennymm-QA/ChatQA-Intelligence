import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Conversation, Message, User
from app.providers import ChatProviderError, ChatTurn
from app.routers.conversations import send_message
from app.schemas import MessageCreate
from app.services.chat import ChatService


class StubProvider:
    name = "test-provider"
    model = "test-model"

    def __init__(self, failure: ChatProviderError | None = None) -> None:
        self.failure = failure
        self.contexts: list[list[ChatTurn]] = []

    def generate(self, prompt: str, context: list[ChatTurn]) -> str:
        self.contexts.append(context)
        if self.failure:
            raise self.failure
        return f"response to: {prompt}"


class ChatProviderRouteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(cls.engine)
        cls.session_factory = sessionmaker(bind=cls.engine, expire_on_commit=False)

    @classmethod
    def tearDownClass(cls) -> None:
        Base.metadata.drop_all(cls.engine)
        cls.engine.dispose()

    def setUp(self) -> None:
        self.db: Session = self.session_factory()
        self.user = User(
            email=f"route-test-{uuid4().hex}@example.com",
            full_name="Route Test",
            password_hash="not-used",
        )
        self.db.add(self.user)
        self.db.flush()
        self.conversation = Conversation(owner_id=self.user.id, title="New conversation")
        self.db.add(self.conversation)
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()

    def test_successful_provider_response_is_persisted_with_model_metadata(self) -> None:
        provider = StubProvider()
        with patch("app.routers.conversations.chat_service", ChatService(provider)):
            result = send_message(
                self.conversation.id,
                MessageCreate(content="Hello"),
                self.db,
                self.user,
            )

        self.assertEqual(result.assistant_message.content, "response to: Hello")
        self.assertEqual(result.assistant_message.response_metadata, {
            "provider": "test-provider",
            "model": "test-model",
        })
        self.assertEqual(provider.contexts, [[]])
        self.assertEqual(
            self.db.scalar(
                select(func.count(Message.id)).where(
                    Message.conversation_id == self.conversation.id
                )
            ),
            2,
        )

    def test_follow_up_receives_prior_conversation_turns_in_order(self) -> None:
        self.db.add_all(
            [
                Message(
                    conversation_id=self.conversation.id,
                    sender_type="user",
                    content="Earlier question",
                ),
                Message(
                    conversation_id=self.conversation.id,
                    sender_type="assistant",
                    content="Earlier answer",
                ),
            ]
        )
        self.db.commit()
        provider = StubProvider()

        with patch("app.routers.conversations.chat_service", ChatService(provider)):
            send_message(
                self.conversation.id,
                MessageCreate(content="Follow-up"),
                self.db,
                self.user,
            )

        self.assertEqual(
            provider.contexts,
            [[
                ChatTurn(role="user", content="Earlier question"),
                ChatTurn(role="assistant", content="Earlier answer"),
            ]],
        )

    def test_provider_failure_returns_api_error_and_rolls_back_both_messages(self) -> None:
        provider = StubProvider(
            ChatProviderError(
                "The AI provider timed out. Please try again.",
                status_code=504,
            )
        )
        with patch("app.routers.conversations.chat_service", ChatService(provider)):
            with self.assertRaises(HTTPException) as raised:
                send_message(
                    self.conversation.id,
                    MessageCreate(content="Hello"),
                    self.db,
                    self.user,
                )

        self.assertEqual(raised.exception.status_code, 504)
        self.assertEqual(raised.exception.detail, "The AI provider timed out. Please try again.")
        self.assertEqual(
            self.db.scalar(
                select(func.count(Message.id)).where(
                    Message.conversation_id == self.conversation.id
                )
            ),
            0,
        )

    def test_rate_limit_failure_preserves_retry_after_and_rolls_back_messages(self) -> None:
        provider = StubProvider(
            ChatProviderError(
                "The AI provider is rate-limiting requests. Wait and try again.",
                status_code=429,
                retry_after="12",
            )
        )
        with patch("app.routers.conversations.chat_service", ChatService(provider)):
            with self.assertRaises(HTTPException) as raised:
                send_message(
                    self.conversation.id,
                    MessageCreate(content="Hello"),
                    self.db,
                    self.user,
                )

        self.assertEqual(raised.exception.status_code, 429)
        self.assertEqual(raised.exception.headers, {"Retry-After": "12"})
        self.assertEqual(
            self.db.scalar(
                select(func.count(Message.id)).where(
                    Message.conversation_id == self.conversation.id
                )
            ),
            0,
        )


if __name__ == "__main__":
    unittest.main()

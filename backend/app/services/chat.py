import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Conversation, Message
from app.providers import ChatProvider, ChatTurn, MockChatProvider


class ChatService:
    def __init__(self, provider: ChatProvider | None = None) -> None:
        self.provider = provider or MockChatProvider()

    def respond(self, db: Session, conversation: Conversation, prompt: str) -> tuple[Message, Message]:
        recent_messages = db.scalars(
            select(Message)
            .where(Message.conversation_id == conversation.id)
            .order_by(Message.created_at.desc(), Message.id.desc())
            .limit(settings.llm_max_context_messages)
        ).all()
        existing = list(reversed(recent_messages))
        context = [ChatTurn(role=message.sender_type, content=message.content) for message in existing]
        user_message = Message(conversation_id=conversation.id, sender_type="user", content=prompt)
        db.add(user_message)
        db.flush()

        response_text = self.provider.generate(prompt, context)
        response_metadata = {"provider": self.provider.name}
        if self.provider.model is not None:
            response_metadata["model"] = self.provider.model
        assistant_message = Message(
            conversation_id=conversation.id,
            sender_type="assistant",
            content=response_text,
            response_metadata=json.dumps(response_metadata),
        )
        db.add(assistant_message)
        if conversation.title == "New conversation" and not existing:
            conversation.title = prompt.strip().splitlines()[0][:60] or "New conversation"
        conversation.updated_at = user_message.created_at
        db.commit()
        db.refresh(user_message)
        db.refresh(assistant_message)
        return user_message, assistant_message

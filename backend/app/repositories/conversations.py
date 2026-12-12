from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Conversation, Message


def get_owned(db: Session, conversation_id: int, owner_id: int) -> Conversation | None:
    return db.scalar(
        select(Conversation).where(Conversation.id == conversation_id, Conversation.owner_id == owner_id)
    )


def count_messages(db: Session, conversation_id: int) -> int:
    return db.scalar(select(func.count(Message.id)).where(Message.conversation_id == conversation_id)) or 0

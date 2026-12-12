from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import Conversation, Message, User
from app.providers import ChatProviderError, create_chat_provider
from app.repositories.conversations import count_messages, get_owned
from app.schemas import (
    ConversationCreate,
    ConversationOut,
    ConversationUpdate,
    MessageCreate,
    MessageOut,
    MessagePairOut,
)
from app.services.chat import ChatService

router = APIRouter(prefix="/api/conversations", tags=["conversations"])
chat_service = ChatService(provider=create_chat_provider())


def owned_conversation(db: Session, conversation_id: int, owner_id: int) -> Conversation:
    conversation = get_owned(db, conversation_id, owner_id)
    if conversation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    return conversation


def serialize_conversation(db: Session, conversation: Conversation) -> ConversationOut:
    return ConversationOut(
        id=conversation.id,
        title=conversation.title,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        message_count=count_messages(db, conversation.id),
    )


def serialize_message(message: Message) -> MessageOut:
    import json

    metadata = json.loads(message.response_metadata) if message.response_metadata else None
    return MessageOut(
        id=message.id,
        sender_type=message.sender_type,
        content=message.content,
        response_metadata=metadata,
        created_at=message.created_at,
    )


@router.post("", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ConversationOut:
    conversation = Conversation(owner_id=user.id, title=payload.title.strip())
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return serialize_conversation(db, conversation)


@router.get("", response_model=list[ConversationOut])
def list_conversations(
    search: str | None = Query(default=None, max_length=160),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ConversationOut]:
    statement = select(Conversation).where(Conversation.owner_id == user.id)
    if search and search.strip():
        statement = statement.where(Conversation.title.ilike(f"%{search.strip()}%"))
    conversations = db.scalars(statement.order_by(Conversation.updated_at.desc()).limit(limit).offset(offset)).all()
    return [serialize_conversation(db, conversation) for conversation in conversations]


@router.get("/{conversation_id}", response_model=ConversationOut)
def get_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ConversationOut:
    return serialize_conversation(db, owned_conversation(db, conversation_id, user.id))


@router.patch("/{conversation_id}", response_model=ConversationOut)
def rename_conversation(
    conversation_id: int,
    payload: ConversationUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ConversationOut:
    conversation = owned_conversation(db, conversation_id, user.id)
    conversation.title = payload.title.strip()
    conversation.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(conversation)
    return serialize_conversation(db, conversation)


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    conversation = owned_conversation(db, conversation_id, user.id)
    db.delete(conversation)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{conversation_id}/messages", response_model=list[MessageOut])
def list_messages(
    conversation_id: int,
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[MessageOut]:
    conversation = owned_conversation(db, conversation_id, user.id)
    messages = db.scalars(
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .limit(limit)
        .offset(offset)
    ).all()
    return [serialize_message(message) for message in messages]


@router.post("/{conversation_id}/messages", response_model=MessagePairOut, status_code=status.HTTP_201_CREATED)
def send_message(
    conversation_id: int,
    payload: MessageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessagePairOut:
    conversation = owned_conversation(db, conversation_id, user.id)
    try:
        user_message, assistant_message = chat_service.respond(db, conversation, payload.content.strip())
    except ChatProviderError as error:
        db.rollback()
        headers = {"Retry-After": error.retry_after} if error.retry_after else None
        raise HTTPException(
            status_code=error.status_code,
            detail=str(error),
            headers=headers,
        ) from None
    return MessagePairOut(
        user_message=serialize_message(user_message),
        assistant_message=serialize_message(assistant_message),
    )

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_admin
from app.models import Conversation, Message, User
from app.schemas import (
    ConversationOut,
    AdminConversationOut,
    DashboardOut,
    PaginatedConversations,
    PaginatedUsers,
    UserOut,
    UserStatusUpdate,
)

router = APIRouter(prefix="/api/admin", tags=["administration"])


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(db: Session = Depends(get_db), _admin: User = Depends(require_admin)) -> DashboardOut:
    total_users = db.scalar(select(func.count(User.id))) or 0
    total_conversations = db.scalar(select(func.count(Conversation.id))) or 0
    total_messages = db.scalar(select(func.count(Message.id))) or 0
    recent = db.execute(
        select(Message.id, Message.content, Message.created_at, User.full_name, Conversation.title)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .join(User, Conversation.owner_id == User.id)
        .where(Message.sender_type == "user")
        .order_by(Message.created_at.desc())
        .limit(8)
    ).all()
    activity = [
        {
            "id": row.id,
            "content": row.content[:120],
            "created_at": row.created_at.isoformat(),
            "user_name": row.full_name,
            "conversation_title": row.title,
        }
        for row in recent
    ]
    return DashboardOut(
        total_users=total_users,
        total_conversations=total_conversations,
        total_messages=total_messages,
        recent_activity=activity,
    )


@router.get("/users", response_model=PaginatedUsers)
def list_users(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> PaginatedUsers:
    total = db.scalar(select(func.count(User.id))) or 0
    users = db.scalars(
        select(User).order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return PaginatedUsers(items=[UserOut.model_validate(user) for user in users], total=total, page=page, page_size=page_size)


@router.patch("/users/{user_id}/status", response_model=UserOut)
def update_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.id == admin.id and not payload.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot disable your own account")
    user.is_active = payload.is_active
    db.commit()
    db.refresh(user)
    return user


@router.get("/conversations", response_model=PaginatedConversations)
def list_conversations(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> PaginatedConversations:
    total = db.scalar(select(func.count(Conversation.id))) or 0
    records = db.execute(
        select(Conversation, User.id, User.full_name, User.email)
        .join(User, Conversation.owner_id == User.id)
        .order_by(Conversation.updated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    items = []
    for conversation, owner_id, owner_name, owner_email in records:
        count = db.scalar(select(func.count(Message.id)).where(Message.conversation_id == conversation.id)) or 0
        items.append(
            AdminConversationOut(
                id=conversation.id,
                title=conversation.title,
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
                message_count=count,
                owner_id=owner_id,
                owner_name=owner_name,
                owner_email=owner_email,
            )
        )
    return PaginatedConversations(items=items, total=total, page=page, page_size=page_size)

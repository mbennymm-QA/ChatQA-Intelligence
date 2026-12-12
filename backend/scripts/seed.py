import os

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select

from app.core.security import hash_password
from app.database import SessionLocal
from app.models import Conversation, Message, User, UserSettings


def main() -> None:
    email = os.getenv("SEED_ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("SEED_ADMIN_PASSWORD", "")
    try:
        email = TypeAdapter(EmailStr).validate_python(email)
    except ValidationError:
        raise SystemExit("Set SEED_ADMIN_EMAIL to a valid email address.") from None
    if not email or len(password) < 12:
        raise SystemExit("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (at least 12 characters) before seeding.")

    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.email == email))
        if admin is None:
            admin = User(
                email=email,
                full_name="ChatQA Administrator",
                password_hash=hash_password(password),
                role="admin",
                settings=UserSettings(theme="light"),
            )
            db.add(admin)
            db.flush()
        elif admin.role != "admin":
            raise SystemExit("The requested seed email already belongs to a non-administrator account.")
        if not admin.conversations:
            conversation = Conversation(owner_id=admin.id, title="Welcome to ChatQA Intelligence")
            conversation.messages = [
                Message(
                    sender_type="assistant",
                    content=(
                        "Welcome! I’m a deterministic mock assistant for the ChatQA Intelligence demo. "
                        "I am not a real AI model. Ask me about common topics or explore the application."
                    ),
                ),
                Message(
                    sender_type="user",
                    content="What can I do here?",
                ),
                Message(
                    sender_type="assistant",
                    content="Create conversations, revisit history, update your profile, and try the local mock chat provider.",
                ),
            ]
            db.add(conversation)
        db.commit()
    print(f"Administrator account ready: {email}")


if __name__ == "__main__":
    main()

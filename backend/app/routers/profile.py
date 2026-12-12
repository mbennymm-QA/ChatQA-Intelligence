from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.database import get_db
from app.dependencies import get_current_user
from app.models import User, UserSettings
from app.schemas import PasswordChange, ProfileOut, SettingsUpdate, UserOut, UserSettingsOut, UserUpdate

router = APIRouter(prefix="/api/profile", tags=["profile"])


def ensure_settings(db: Session, user: User) -> UserSettings:
    if user.settings is None:
        user.settings = UserSettings(theme="light")
        db.add(user.settings)
        db.commit()
        db.refresh(user)
    return user.settings


@router.get("", response_model=ProfileOut)
def get_profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> ProfileOut:
    settings = ensure_settings(db, user)
    return ProfileOut(user=UserOut.model_validate(user), settings=UserSettingsOut(theme=settings.theme))


@router.patch("", response_model=UserOut)
def update_profile(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> User:
    user.full_name = payload.full_name.strip()
    db.commit()
    db.refresh(user)
    return user


@router.put("/settings", response_model=UserSettingsOut)
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UserSettingsOut:
    settings = ensure_settings(db, user)
    settings.theme = payload.theme
    db.commit()
    return UserSettingsOut(theme=settings.theme)


@router.put("/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    payload: PasswordChange,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    user.password_hash = hash_password(payload.new_password)
    db.commit()

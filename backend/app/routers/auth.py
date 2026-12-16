"""Authentication and demo account directory routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import DemoAccountOut, LoginRequest, TokenResponse, UserOut
from app.security import ROLE_PERMISSIONS, create_access_token, get_current_user, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DEMO_PASSWORDS = {
    "admin@dbtimemachine.dev": "Admin@123",
    "restorer@dbtimemachine.dev": "Restore@123",
    "auditor@dbtimemachine.dev": "Audit@123",
    "viewer@dbtimemachine.dev": "View@123",
}


def serialize_user(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        title=user.title,
        avatar_accent=user.avatar_accent,
        permissions=sorted(ROLE_PERMISSIONS.get(user.role, set())),
        created_at=user.created_at,
    )


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(subject=user.email, role=user.role)
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return serialize_user(current_user)


@router.get("/demo-accounts", response_model=list[DemoAccountOut])
def list_demo_accounts(db: Session = Depends(get_db)) -> list[DemoAccountOut]:
    users = db.query(User).order_by(User.id.asc()).all()
    results: list[DemoAccountOut] = []
    for u in users:
        perms = ROLE_PERMISSIONS.get(u.role, set())
        results.append(
            DemoAccountOut(
                name=u.name,
                email=u.email,
                role=u.role,
                title=u.title,
                avatar_accent=u.avatar_accent,
                demo_password=DEMO_PASSWORDS.get(u.email, "Demo@123"),
                can_restore="restore" in perms,
                can_edit="edit" in perms,
            )
        )
    return results

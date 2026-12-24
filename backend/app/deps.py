from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import Router, User
from .roles import ROLE_USER, can_manage_accounts
from .security import decode_access_token, decrypt_secret
from .mikrotik.client import MikroTikClient
from .config import get_settings

bearer = HTTPBearer(auto_error=True)


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    try:
        payload = decode_access_token(creds.credentials)
        user_id = int(payload.get("sub"))
    except (ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token tidak valid")
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User tidak ditemukan")
    if not getattr(user, "role", None):
        user.role = ROLE_USER
    return user


def require_account_manager(user: User = Depends(get_current_user)) -> User:
    if not can_manage_accounts(user.role or ROLE_USER):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak. Hanya Admin / Super Admin yang dapat mengelola akun.",
        )
    return user


def get_owned_router(
    router_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Router:
    router = db.get(Router, router_id)
    if not router or router.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Router tidak ditemukan")
    return router


def mikrotik_client_for(router: Router) -> MikroTikClient:
    settings = get_settings()
    try:
        password = decrypt_secret(router.password_encrypted)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="Gagal decrypt password router") from exc
    return MikroTikClient(
        host=router.host,
        username=router.username,
        password=password,
        port=router.api_port,
        timeout=settings.mikrotik_timeout,
    )

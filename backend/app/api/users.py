from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_account_manager
from app.models import User
from app.roles import (
    ALL_ROLES,
    ROLE_SUPER_ADMIN,
    ROLE_USER,
    can_manage_target,
    manageable_roles,
)
from app.schemas import ManagedUserCreate, ManagedUserUpdate, UserOut
from app.security import hash_password

router = APIRouter(prefix="/users", tags=["users"])


def _role_of(user: User) -> str:
    return getattr(user, "role", None) or ROLE_USER


@router.get("/manageable-roles")
def list_manageable_roles(actor: User = Depends(require_account_manager)):
    return {"roles": manageable_roles(_role_of(actor))}


@router.get("", response_model=list[UserOut])
def list_users(
    actor: User = Depends(require_account_manager),
    db: Session = Depends(get_db),
):
    allowed = set(manageable_roles(_role_of(actor)))
    rows = db.query(User).order_by(User.id.desc()).all()
    return [u for u in rows if _role_of(u) in allowed]


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: ManagedUserCreate,
    actor: User = Depends(require_account_manager),
    db: Session = Depends(get_db),
):
    role = (payload.role or ROLE_USER).strip()
    if role not in ALL_ROLES:
        raise HTTPException(status_code=400, detail="Role tidak valid")
    if not can_manage_target(_role_of(actor), role):
        raise HTTPException(
            status_code=403,
            detail="Anda tidak berhak membuat akun dengan role tersebut",
        )
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email sudah terdaftar")
    user = User(
        email=email,
        full_name=(payload.full_name or "").strip(),
        hashed_password=hash_password(payload.password),
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: ManagedUserUpdate,
    actor: User = Depends(require_account_manager),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Akun tidak ditemukan")
    if target.id == actor.id:
        raise HTTPException(status_code=400, detail="Tidak dapat mengubah akun Anda sendiri dari sini")
    if not can_manage_target(_role_of(actor), _role_of(target)):
        raise HTTPException(status_code=403, detail="Anda tidak berhak mengelola akun ini")

    if payload.role is not None:
        new_role = payload.role.strip()
        if new_role not in ALL_ROLES:
            raise HTTPException(status_code=400, detail="Role tidak valid")
        if not can_manage_target(_role_of(actor), new_role):
            raise HTTPException(status_code=403, detail="Anda tidak berhak menetapkan role tersebut")
        if _role_of(target) == ROLE_SUPER_ADMIN and new_role != ROLE_SUPER_ADMIN:
            # Never demote seeded supers via admin tools except by another super managing... 
            # Super targets aren't manageable anyway (not in manageable_roles).
            pass
        target.role = new_role

    if payload.email is not None:
        email = str(payload.email).lower()
        clash = db.query(User).filter(User.email == email, User.id != target.id).first()
        if clash:
            raise HTTPException(status_code=400, detail="Email sudah dipakai akun lain")
        target.email = email

    if payload.full_name is not None:
        target.full_name = payload.full_name.strip()

    if payload.password:
        target.hashed_password = hash_password(payload.password)

    db.add(target)
    db.commit()
    db.refresh(target)
    return target


@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    actor: User = Depends(require_account_manager),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Akun tidak ditemukan")
    if target.id == actor.id:
        raise HTTPException(status_code=400, detail="Tidak dapat menghapus akun Anda sendiri")
    if not can_manage_target(_role_of(actor), _role_of(target)):
        raise HTTPException(status_code=403, detail="Anda tidak berhak menghapus akun ini")
    db.delete(target)
    db.commit()
    return {"ok": True}

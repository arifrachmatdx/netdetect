from __future__ import annotations

from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.database import SessionLocal, engine
from app.models import User
from app.roles import ROLE_ADMIN, ROLE_SUPER_ADMIN, ROLE_USER
from app.security import hash_password

# Seeded staff accounts (change after first login in production).
SEED_SUPER_ADMIN = {
    "email": "superadmin@netdetect.com",
    "full_name": "Super Admin",
    "password": "ChangeMe-SuperAdmin1!",
    "role": ROLE_SUPER_ADMIN,
}
SEED_ADMIN = {
    "email": "admin@netdetect.com",
    "full_name": "Admin NetDetect",
    "password": "ChangeMe-Admin1!",
    "role": ROLE_ADMIN,
}

# Legacy seed emails (rejected by EmailStr) → migrate to valid domains.
LEGACY_EMAIL_MAP = {
    "superadmin@netdetect.local": "superadmin@netdetect.com",
    "admin@netdetect.local": "admin@netdetect.com",
}


def ensure_user_role_column() -> None:
    """Add users.role for existing SQLite DBs created before RBAC."""
    insp = inspect(engine)
    if "users" not in insp.get_table_names():
        return
    cols = {c["name"] for c in insp.get_columns("users")}
    if "role" in cols:
        return
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR(32) DEFAULT 'user'"))
        conn.execute(text("UPDATE users SET role = 'user' WHERE role IS NULL OR role = ''"))


def _upsert_seed(db: Session, data: dict) -> None:
    email = data["email"].lower()
    user = db.query(User).filter(User.email == email).first()
    if user:
        user.role = data["role"]
        user.full_name = data["full_name"]
        # Keep seed credentials predictable for local/dev bootstrap.
        user.hashed_password = hash_password(data["password"])
        return
    db.add(
        User(
            email=email,
            full_name=data["full_name"],
            hashed_password=hash_password(data["password"]),
            role=data["role"],
        )
    )


def seed_staff_accounts() -> None:
    db = SessionLocal()
    try:
        for old_email, new_email in LEGACY_EMAIL_MAP.items():
            legacy = db.query(User).filter(User.email == old_email).first()
            if not legacy:
                continue
            clash = db.query(User).filter(User.email == new_email).first()
            if clash and clash.id != legacy.id:
                db.delete(legacy)
            else:
                legacy.email = new_email

        _upsert_seed(db, SEED_SUPER_ADMIN)
        _upsert_seed(db, SEED_ADMIN)
        # Normalize legacy rows without role
        for u in db.query(User).all():
            if not u.role:
                u.role = ROLE_USER
        db.commit()
    finally:
        db.close()


def bootstrap_db() -> None:
    ensure_user_role_column()
    seed_staff_accounts()

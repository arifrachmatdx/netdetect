from __future__ import annotations

ROLE_SUPER_ADMIN = "super_admin"
ROLE_ADMIN = "admin"
ROLE_USER = "user"

ALL_ROLES = (ROLE_SUPER_ADMIN, ROLE_ADMIN, ROLE_USER)

ROLE_LABELS = {
    ROLE_SUPER_ADMIN: "Super Admin",
    ROLE_ADMIN: "Admin",
    ROLE_USER: "User",
}


def is_staff(role: str) -> bool:
    return role in (ROLE_SUPER_ADMIN, ROLE_ADMIN)


def can_manage_accounts(role: str) -> bool:
    return is_staff(role)


def manageable_roles(actor_role: str) -> list[str]:
    """Roles the actor is allowed to create / edit / delete."""
    if actor_role == ROLE_SUPER_ADMIN:
        return [ROLE_ADMIN, ROLE_USER]
    if actor_role == ROLE_ADMIN:
        return [ROLE_USER]
    return []


def can_manage_target(actor_role: str, target_role: str) -> bool:
    return target_role in manageable_roles(actor_role)

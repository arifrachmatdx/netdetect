from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, get_owned_router, mikrotik_client_for
from app.mikrotik import MikroTikError, run_diagnostics
from app.default_aliases import seed_default_aliases
from app.models import Router, User
from app.schemas import RouterCreate, RouterOut, RouterUpdate
from app.security import encrypt_secret

router = APIRouter(prefix="/routers", tags=["routers"])


@router.get("", response_model=list[RouterOut])
def list_routers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Router).filter(Router.owner_id == user.id).order_by(Router.id.desc()).all()


@router.post("", response_model=RouterOut)
def create_router(payload: RouterCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = Router(
        owner_id=user.id,
        name=payload.name.strip(),
        host=payload.host.strip(),
        api_port=payload.api_port,
        username=payload.username.strip(),
        password_encrypted=encrypt_secret(payload.password),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    seed_default_aliases(db, item.id)
    return item


@router.get("/{router_id}", response_model=RouterOut)
def get_router(router_obj: Router = Depends(get_owned_router)):
    return router_obj


@router.patch("/{router_id}", response_model=RouterOut)
def update_router(
    payload: RouterUpdate,
    router_obj: Router = Depends(get_owned_router),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        router_obj.name = payload.name.strip()
    if payload.host is not None:
        router_obj.host = payload.host.strip()
    if payload.api_port is not None:
        router_obj.api_port = payload.api_port
    if payload.username is not None:
        router_obj.username = payload.username.strip()
    router_obj.updated_at = datetime.utcnow()
    db.add(router_obj)
    db.commit()
    db.refresh(router_obj)
    return router_obj


@router.delete("/{router_id}")
def delete_router(router_obj: Router = Depends(get_owned_router), db: Session = Depends(get_db)):
    db.delete(router_obj)
    db.commit()
    return {"ok": True}


@router.post("/{router_id}/test-connection")
def test_connection(router_obj: Router = Depends(get_owned_router)):
    client = mikrotik_client_for(router_obj)
    ping = client.ping_host()
    if not ping["ok"]:
        raise HTTPException(status_code=400, detail=ping["message"])
    try:
        client.connect()
        diagnostics = run_diagnostics(client)
    except MikroTikError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        client.disconnect()
    return {"ok": True, "ping": ping, "diagnostics": diagnostics}

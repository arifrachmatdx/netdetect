from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, monitor, routers_crud, users
from app.bootstrap import bootstrap_db
from app.config import get_settings
from app.database import Base, engine

settings = get_settings()

app = FastAPI(title=settings.app_name, version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(routers_crud.router, prefix="/api")
app.include_router(monitor.router, prefix="/api")
app.include_router(users.router, prefix="/api")


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    bootstrap_db()


@app.get("/api/health")
def health():
    return {"ok": True, "app": settings.app_name}

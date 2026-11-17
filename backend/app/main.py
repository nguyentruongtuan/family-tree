from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app import db
from app.config import get_settings
from app.routers import invitations, nodes, public, trees, users
from app.uploads import upload_dir


@asynccontextmanager
async def lifespan(_: FastAPI):
    await db.connect()
    yield
    await db.close()


def create_app(*, use_lifespan: bool = True) -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Family Tree API", lifespan=lifespan if use_lifespan else None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_url],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    for r in (users.router, trees.router, nodes.router, invitations.router, public.router):
        app.include_router(r)
    app.mount("/uploads", StaticFiles(directory=upload_dir()), name="uploads")

    @app.get("/api/health")
    async def health():
        return {"status": "ok"}

    return app


app = create_app()

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api.crawler import router as crawler_router
from app.api.cv_match import router as cv_match_router
from app.api.health import router as health_router
from app.core.config import get_settings
from app.core.model_loader import ModelRegistry


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    registry = ModelRegistry(settings.models_dir)
    registry.load()
    application.state.model_registry = registry
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title="Job-Matching v2 AI & Crawler Service",
        version=settings.app_version,
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:4000", "http://backend:4000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.middleware("http")
    async def attach_request_id(request: Request, call_next: object) -> Response:
        request_id = request.headers.get("X-Request-Id") or f"req_{uuid4()}"
        response: Response = await call_next(request)  # type: ignore[operator]
        response.headers["X-Request-Id"] = request_id
        return response

    application.include_router(health_router)
    application.include_router(crawler_router)
    application.include_router(cv_match_router)
    return application


app = create_app()

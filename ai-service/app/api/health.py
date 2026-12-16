from fastapi import APIRouter, Depends, Request

from app.core.config import get_settings
from app.core.security import verify_internal_api_key
from app.schemas.health import LivenessResponse, ReadinessResponse

router = APIRouter(tags=["Health"])


@router.get("/health/live", response_model=LivenessResponse)
def health_live() -> LivenessResponse:
    settings = get_settings()
    return LivenessResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
    )


@router.get("/health/ready", response_model=ReadinessResponse)
def health_ready(request: Request) -> ReadinessResponse:
    settings = get_settings()
    model_state = request.app.state.model_registry.state
    return ReadinessResponse(
        status="ok",
        service=settings.app_name,
        model_name=model_state.model_name,
        model_version=model_state.model_version,
        model_mode=model_state.mode,
    )


@router.get(
    "/internal/v1/status",
    dependencies=[Depends(verify_internal_api_key)],
    response_model=ReadinessResponse,
)
def internal_status(request: Request) -> ReadinessResponse:
    return health_ready(request)

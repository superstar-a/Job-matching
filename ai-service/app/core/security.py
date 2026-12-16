import secrets

from fastapi import Header, HTTPException, status

from app.core.config import get_settings


def verify_internal_api_key(
    x_internal_api_key: str | None = Header(default=None, alias="X-Internal-Api-Key"),
) -> None:
    """Protects /internal/v1/* endpoints so only the Backend API Gateway can call them."""
    expected = get_settings().internal_api_key
    if not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal API key.",
        )

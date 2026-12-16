from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_health_live_and_ready() -> None:
    with TestClient(create_app()) as client:
        live = client.get("/health/live")
        assert live.status_code == 200
        assert live.headers["x-request-id"].startswith("req_")
        assert live.json()["status"] == "ok"

        ready = client.get("/health/ready", headers={"X-Request-Id": "req_trace_ai"})
        assert ready.status_code == 200
        assert ready.headers["x-request-id"] == "req_trace_ai"
        body = ready.json()
        assert body["status"] == "ok"
        assert body["model_name"] == "job-matcher"


def test_internal_status_requires_api_key() -> None:
    with TestClient(create_app()) as client:
        unauthorized = client.get("/internal/v1/status")
        assert unauthorized.status_code == 401

        valid_key = get_settings().internal_api_key
        authorized = client.get(
            "/internal/v1/status",
            headers={"X-Internal-Api-Key": valid_key},
        )
        assert authorized.status_code == 200
        assert authorized.json()["status"] == "ok"

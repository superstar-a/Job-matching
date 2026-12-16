from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_crawler_scrape_endpoint_requires_key_and_returns_jobs() -> None:
    with TestClient(create_app()) as client:
        unauth = client.post("/internal/v1/crawler/scrape", json={"source_name": "vn-jobboard"})
        assert unauth.status_code == 401

        key = get_settings().internal_api_key
        res = client.post(
            "/internal/v1/crawler/scrape",
            headers={"X-Internal-Api-Key": key},
            json={"source_name": "vn-jobboard", "limit": 2},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["source_name"] == "vn-jobboard"
        assert body["scraped_count"] == 2
        assert len(body["jobs"]) == 2

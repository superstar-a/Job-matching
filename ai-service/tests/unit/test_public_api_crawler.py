from app.api.crawler import resolve_adapter
from app.services.crawler.public_api_adapter import (
    PublicJobApiAdapter,
    parse_arbeitnow_payload,
    parse_remotive_payload,
    strip_html,
)


def test_strip_html_removes_markup() -> None:
    assert (
        strip_html("<p>Build <b>NestJS</b> &amp; PostgreSQL</p>") == "Build NestJS &amp; PostgreSQL"
    )


def test_parse_remotive_payload_extracts_nlp_skills_and_deduplicates() -> None:
    sample = {
        "jobs": [
            {
                "id": 9001,
                "title": "Senior Backend Engineer (TypeScript & PostgreSQL)",
                "company_name": "RemoteTech",
                "candidate_required_location": "Worldwide",
                "url": "https://remotive.com/job/9001",
                "tags": ["nestjs", "docker", "redis"],
                "description": (
                    "<p>Build scalable APIs with TypeScript, NestJS, PostgreSQL, Redis, Docker.</p>"
                ),
            },
            {
                "id": 9001,
                "title": "Duplicate ID should be skipped",
                "company_name": "RemoteTech",
                "description": "Duplicate",
            },
        ]
    }
    jobs = parse_remotive_payload(sample, limit=10)
    assert len(jobs) == 1
    assert jobs[0].external_id == "remotive-9001"
    assert jobs[0].work_mode == "REMOTE"
    assert "PostgreSQL" in jobs[0].required_skills
    assert "NestJS" in jobs[0].required_skills


def test_parse_arbeitnow_payload_normalizes_remote_and_skills() -> None:
    sample = {
        "data": [
            {
                "slug": "python-fastapi-engineer-berlin",
                "title": "Python FastAPI AI Engineer",
                "company_name": "EuroAI GmbH",
                "location": "Berlin",
                "remote": True,
                "url": "https://www.arbeitnow.com/view/python-fastapi-engineer-berlin",
                "tags": ["Python", "Docker"],
                "description": (
                    "<div>We build NLP microservices using Python, FastAPI, "
                    "PostgreSQL and Docker.</div>"
                ),
            }
        ]
    }
    jobs = parse_arbeitnow_payload(sample, limit=10)
    assert len(jobs) == 1
    assert jobs[0].external_id == "arbeitnow-python-fastapi-engineer-berlin"
    assert jobs[0].work_mode == "REMOTE"
    assert "FastAPI" in jobs[0].required_skills
    assert "Python" in jobs[0].required_skills


def test_resolve_adapter_selects_public_api_or_html() -> None:
    assert isinstance(resolve_adapter("remotive"), PublicJobApiAdapter)
    assert isinstance(resolve_adapter("arbeitnow"), PublicJobApiAdapter)
    html_adapter = resolve_adapter("vn-jobboard")
    assert html_adapter.source_name == "vn-jobboard"

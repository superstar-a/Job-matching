from app.api.crawler import resolve_adapter
from app.services.crawler.public_api_adapter import (
    PublicJobApiAdapter,
    parse_arbeitnow_payload,
    parse_fit_hcmus_payload,
    parse_remotive_payload,
    parse_uit_forum_payload,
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


def test_parse_uit_forum_payload_normalizes_vietnamese_and_extracts_skills() -> None:
    sample = {
        "topic_list": {
            "topics": [
                {
                    "id": 165472,
                    "slug": "tma-tester-intern",
                    "title": "TMA Tech Group tuye\u0302\u0309n du\u0323ng Tester Intern",
                    "tags": [{"name": "internship"}, {"name": "tuyển-dụng"}],
                },
                {
                    "id": 165399,
                    "slug": "alphasphere-fullstack",
                    "title": "[ALPHASPHERE HIRING] Full-Stack Developer Trainee Program",
                    "tags": ["internship", "developer"],
                },
            ]
        }
    }

    def fake_detail(topic_id: int) -> str:
        if topic_id == 165399:
            return "<p>Build web apps with TypeScript, React, Node.js, PostgreSQL and Docker.</p>"
        return "<p>QA &amp; Automation Testing with Python and Git.</p>"

    jobs = parse_uit_forum_payload(sample, limit=10, detail_fetcher=fake_detail)
    assert len(jobs) == 2
    assert jobs[0].external_id == "uit-forum-165472"
    assert jobs[0].company_name == "TMA Tech Group"
    assert "tuyển dụng" in jobs[0].title
    assert jobs[0].currency == "VND"
    assert jobs[1].company_name == "ALPHASPHERE"
    assert "TypeScript" in jobs[1].required_skills
    assert "React" in jobs[1].required_skills


def test_parse_fit_hcmus_payload_extracts_vietnamese_jobs_and_skills() -> None:
    sample = {
        "Status": "OK",
        "Results": {
            "Total": 2981,
            "Posts": [
                {
                    "PostID": 17727,
                    "PostTitle": "[Q2] Golden Owl Corporation Tuyển dụng Thực Tập Sinh AI",
                    "PostDetailsUrl": "/vn/Default.aspx?tabid=292&newsid=17727",
                },
                {
                    "PostID": 10001,
                    "PostTitle": "Old Expired Job",
                    "PostDetailsUrl": "/vn/Default.aspx?tabid=292&newsid=10001",
                },
            ],
        },
    }

    def fake_fit_detail(url: str) -> str:
        if "10001" in url:
            return "<p>Hạn nộp: 01/01/2020. Đã hết hạn tuyển.</p>"
        return (
            "<p>Tuyển thực tập sinh Python, FastAPI, Docker và Machine Learning. "
            "Hạn nộp: 31/12/2030.</p>"
        )

    jobs = parse_fit_hcmus_payload(
        sample,
        limit=10,
        detail_fetcher=fake_fit_detail,
    )
    assert len(jobs) == 1
    assert jobs[0].external_id == "fit-hcmus-17727"
    assert jobs[0].company_name == "Golden Owl Corporation"
    assert jobs[0].expires_at is not None and jobs[0].expires_at.startswith("2030-12-31")
    assert (
        jobs[0].source_url == "https://www.fit.hcmus.edu.vn/vn/Default.aspx?tabid=292&newsid=17727"
    )
    assert "Python" in jobs[0].required_skills
    assert "FastAPI" in jobs[0].required_skills


def test_resolve_adapter_selects_public_api_or_html() -> None:
    assert isinstance(resolve_adapter("remotive"), PublicJobApiAdapter)
    assert isinstance(resolve_adapter("arbeitnow"), PublicJobApiAdapter)
    assert isinstance(resolve_adapter("uit-forum"), PublicJobApiAdapter)
    assert isinstance(resolve_adapter("fit-hcmus"), PublicJobApiAdapter)
    html_adapter = resolve_adapter("vn-jobboard")
    assert html_adapter.source_name == "vn-jobboard"

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_cv_analyze_and_batch_match_endpoints() -> None:
    key = get_settings().internal_api_key
    headers = {"X-Internal-Api-Key": key}

    with TestClient(create_app()) as client:
        analyze = client.post(
            "/internal/v1/cv/analyze",
            headers=headers,
            json={
                "raw_text": (
                    "Full-stack developer with 2 years experience in TypeScript, "
                    "NestJS, React, PostgreSQL and Docker."
                )
            },
        )
        assert analyze.status_code == 200
        cv_data = analyze.json()
        assert cv_data["years_experience"] == 2
        extracted_names = [s["name"] for s in cv_data["skills"]]
        assert "NestJS" in extracted_names
        assert "PostgreSQL" in extracted_names

        batch = client.post(
            "/internal/v1/match/batch",
            headers=headers,
            json={
                "cv_text": cv_data["extracted_text"],
                "candidate_skills": extracted_names,
                "candidate_years_exp": cv_data["years_experience"],
                "jobs": [
                    {
                        "job_id": "job-low",
                        "title": "Java Spring Developer",
                        "description": "Enterprise Java systems",
                        "requirements": "Java, Spring Boot",
                        "min_years_exp": 5,
                        "required_skills": ["Java", "Spring Boot"],
                        "preferred_skills": ["Kubernetes"],
                    },
                    {
                        "job_id": "job-high",
                        "title": "Backend NestJS Engineer",
                        "description": "NestJS PostgreSQL Docker APIs",
                        "requirements": "TypeScript, NestJS, PostgreSQL",
                        "min_years_exp": 1,
                        "required_skills": ["TypeScript", "NestJS", "PostgreSQL"],
                        "preferred_skills": ["Docker"],
                    },
                ],
            },
        )
        assert batch.status_code == 200
        results = batch.json()["results"]
        assert len(results) == 2
        assert results[0]["job_id"] == "job-high"
        assert results[0]["match_score"] > results[1]["match_score"]
        assert results[0]["recommendation"] == "HIGH_FIT"

import base64
import io
from pathlib import Path

import joblib
import pytest
from docx import Document
from sklearn.dummy import DummyRegressor

from app.core.model_loader import ModelRegistry
from app.services.matcher_service import JobMatchCandidateInput, score_single_job
from app.services.nlp_service import (
    extract_skills_from_text,
    extract_years_experience,
    recommend_adjacent_skills,
)
from app.services.parser_service import decode_base64_file, extract_text_from_bytes


def test_nlp_extracts_bilingual_skills_experience_and_adjacent_rules() -> None:
    cv_text = """
    Kỹ sư phần mềm với 3 năm kinh nghiệm xây dựng backend bằng NestJS, TS, Postgres và Docker.
    Thành thạo ReactJS, RESTful API, Git.
    """
    skills = extract_skills_from_text(cv_text)
    names = {s.name for s in skills}
    assert {"NestJS", "TypeScript", "PostgreSQL", "Docker", "React", "REST API", "Git"}.issubset(
        names
    )
    assert extract_years_experience(cv_text) == 3

    adjacent = recommend_adjacent_skills(list(names))
    assert "Redis" in adjacent


def test_parser_extracts_docx_and_plain_text_and_rejects_unknown_mime() -> None:
    doc = Document()
    doc.add_paragraph("Senior Python FastAPI Engineer with 4 years experience")
    buf = io.BytesIO()
    doc.save(buf)

    docx_text = extract_text_from_bytes(
        buf.getvalue(),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    assert "FastAPI" in docx_text

    plain = extract_text_from_bytes(b"Hello NestJS", "text/plain")
    assert plain == "Hello NestJS"

    encoded = base64.b64encode(b"sample").decode("ascii")
    assert decode_base64_file(encoded) == b"sample"

    with pytest.raises(ValueError):
        extract_text_from_bytes(b"abc", "image/png")

    with pytest.raises(ValueError):
        decode_base64_file("!!!not-base64!!!")


def test_matcher_supports_both_baseline_and_colab_joblib_artifact(tmp_path: Path) -> None:
    job = JobMatchCandidateInput(
        job_id="job-1",
        title="Backend NestJS Engineer",
        description="Build APIs with NestJS and PostgreSQL",
        requirements="TypeScript, NestJS, PostgreSQL, Redis",
        min_years_exp=2,
        required_skills=["TypeScript", "NestJS", "PostgreSQL"],
        preferred_skills=["Redis"],
    )

    # 1. Baseline mode
    registry = ModelRegistry(tmp_path)
    baseline_state = registry.load()
    res = score_single_job(
        cv_text="Backend Engineer using TypeScript, NestJS, PostgreSQL and Docker.",
        candidate_skills=["TypeScript", "NestJS", "PostgreSQL"],
        candidate_years_exp=3,
        job=job,
        model_state=baseline_state,
    )
    assert res.match_score >= 65.0
    assert res.missing_required_skills == []
    assert res.missing_preferred_skills == ["Redis"]

    # 2. Colab joblib artifact mode
    dummy = DummyRegressor(strategy="constant", constant=88.5)
    dummy.fit([[1.0, 1.0, 0.5, 1.0]], [88.5])
    joblib.dump(dummy, tmp_path / "matcher.joblib")
    (tmp_path / "model_metadata.json").write_text(
        '{"model_name": "job-matcher", "model_version": "colab-v1"}',
        encoding="utf-8",
    )

    artifact_state = registry.load()
    assert artifact_state.mode == "artifact"
    res_art = score_single_job(
        cv_text="TypeScript NestJS",
        candidate_skills=["TypeScript"],
        candidate_years_exp=1,
        job=job,
        model_state=artifact_state,
    )
    assert res_art.model_version == "colab-v1"
    assert res_art.match_score == 88.5
    assert res_art.recommendation == "HIGH_FIT"

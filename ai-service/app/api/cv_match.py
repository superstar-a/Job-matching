from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.core.security import verify_internal_api_key
from app.services.matcher_service import (
    JobMatchCandidateInput,
    JobMatchOutput,
    score_single_job,
)
from app.services.nlp_service import (
    extract_skills_from_text,
    extract_years_experience,
    recommend_adjacent_skills,
)
from app.services.parser_service import decode_base64_file, extract_text_from_bytes

router = APIRouter(
    prefix="/internal/v1",
    tags=["CV & Matching"],
    dependencies=[Depends(verify_internal_api_key)],
)


class CvAnalyzeRequest(BaseModel):
    file_base64: str | None = None
    mime_type: str = "text/plain"
    raw_text: str | None = None


class ExtractedSkillItem(BaseModel):
    name: str
    normalized_name: str
    confidence: float


class CvAnalyzeResponse(BaseModel):
    extracted_text: str
    word_count: int
    years_experience: int
    skills: list[ExtractedSkillItem]
    recommended_adjacent_skills: list[str]


class BatchMatchRequest(BaseModel):
    cv_text: str
    candidate_skills: list[str] = Field(default_factory=list)
    candidate_years_exp: int = 0
    jobs: list[JobMatchCandidateInput]


class BatchMatchResponse(BaseModel):
    model_version: str
    model_mode: str
    results: list[JobMatchOutput]


@router.post("/cv/analyze", response_model=CvAnalyzeResponse)
def analyze_cv(payload: CvAnalyzeRequest) -> CvAnalyzeResponse:
    if payload.raw_text is not None and payload.raw_text.strip():
        text = payload.raw_text.strip()
    elif payload.file_base64:
        try:
            raw_bytes = decode_base64_file(payload.file_base64)
            text = extract_text_from_bytes(raw_bytes, payload.mime_type)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either file_base64 or raw_text must be provided.",
        )

    skills = extract_skills_from_text(text)
    years_exp = extract_years_experience(text)
    adjacent = recommend_adjacent_skills([s.name for s in skills])

    return CvAnalyzeResponse(
        extracted_text=text,
        word_count=len(text.split()),
        years_experience=years_exp,
        skills=[
            ExtractedSkillItem(
                name=s.name,
                normalized_name=s.normalized_name,
                confidence=s.confidence,
            )
            for s in skills
        ],
        recommended_adjacent_skills=adjacent,
    )


@router.post("/match/batch", response_model=BatchMatchResponse)
def match_batch(payload: BatchMatchRequest, request: Request) -> BatchMatchResponse:
    model_state = request.app.state.model_registry.state
    scored = [
        score_single_job(
            cv_text=payload.cv_text,
            candidate_skills=payload.candidate_skills,
            candidate_years_exp=payload.candidate_years_exp,
            job=job,
            model_state=model_state,
        )
        for job in payload.jobs
    ]
    scored.sort(key=lambda item: item.match_score, reverse=True)

    return BatchMatchResponse(
        model_version=model_state.model_version,
        model_mode=model_state.mode,
        results=scored,
    )

from typing import Any, Literal

from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.core.model_loader import LoadedModelState
from app.services.nlp_service import normalize_skill_name


class JobMatchCandidateInput(BaseModel):
    job_id: str
    title: str
    description: str
    requirements: str
    min_years_exp: int = 0
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)


class MatchBreakdown(BaseModel):
    required_skills_score: float
    preferred_skills_score: float
    semantic_similarity_score: float
    experience_fit_score: float


class JobMatchOutput(BaseModel):
    job_id: str
    model_version: str
    match_score: float
    breakdown: MatchBreakdown
    matched_skills: list[str]
    missing_required_skills: list[str]
    missing_preferred_skills: list[str]
    recommendation: Literal["HIGH_FIT", "MODERATE_FIT", "LOW_FIT"]


def compute_tfidf_cosine(cv_text: str, job_text: str) -> float:
    """Computes TF-IDF cosine similarity in [0.0, 1.0] safely for any input text."""
    clean_cv = cv_text.strip()
    clean_job = job_text.strip()
    if not clean_cv or not clean_job:
        return 0.0
    try:
        vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        matrix = vectorizer.fit_transform([clean_cv, clean_job])
        sim = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
        return max(0.0, min(1.0, sim))
    except ValueError:
        return 0.0


def score_single_job(
    cv_text: str,
    candidate_skills: list[str],
    candidate_years_exp: int,
    job: JobMatchCandidateInput,
    model_state: LoadedModelState,
) -> JobMatchOutput:
    """Computes an Explainable Match Score using Colab artifact (if loaded) or TF-IDF baseline."""
    cand_norm = {normalize_skill_name(s): s for s in candidate_skills}

    req_matched: list[str] = []
    req_missing: list[str] = []
    for skill in job.required_skills:
        if normalize_skill_name(skill) in cand_norm:
            req_matched.append(skill)
        else:
            req_missing.append(skill)

    pref_matched: list[str] = []
    pref_missing: list[str] = []
    for skill in job.preferred_skills:
        if normalize_skill_name(skill) in cand_norm:
            pref_matched.append(skill)
        else:
            pref_missing.append(skill)

    req_ratio = len(req_matched) / len(job.required_skills) if job.required_skills else 1.0
    pref_ratio = len(pref_matched) / len(job.preferred_skills) if job.preferred_skills else 1.0

    job_corpus = f"{job.title} {job.description} {job.requirements} " + " ".join(
        job.required_skills + job.preferred_skills
    )
    tfidf_sim = compute_tfidf_cosine(cv_text, job_corpus)

    if job.min_years_exp <= 0 or candidate_years_exp >= job.min_years_exp:
        exp_ratio = 1.0
    else:
        exp_ratio = max(0.2, candidate_years_exp / job.min_years_exp)

    if model_state.mode == "artifact" and model_state.artifact is not None:
        features = [[req_ratio, pref_ratio, tfidf_sim, exp_ratio]]
        predicted: Any = model_state.artifact.predict(features)[0]
        raw_score = float(predicted)
        # Support models predicting either 0..1 probability or 0..100 score
        final_score = raw_score * 100.0 if raw_score <= 1.0 else raw_score
    else:
        final_score = req_ratio * 55.0 + tfidf_sim * 25.0 + pref_ratio * 10.0 + exp_ratio * 10.0

    clamped = round(max(0.0, min(100.0, final_score)), 1)
    recommendation: Literal["HIGH_FIT", "MODERATE_FIT", "LOW_FIT"] = (
        "HIGH_FIT" if clamped >= 75.0 else "MODERATE_FIT" if clamped >= 45.0 else "LOW_FIT"
    )

    return JobMatchOutput(
        job_id=job.job_id,
        model_version=model_state.model_version,
        match_score=clamped,
        breakdown=MatchBreakdown(
            required_skills_score=round(req_ratio * 100.0, 1),
            preferred_skills_score=round(pref_ratio * 100.0, 1),
            semantic_similarity_score=round(tfidf_sim * 100.0, 1),
            experience_fit_score=round(exp_ratio * 100.0, 1),
        ),
        matched_skills=req_matched + pref_matched,
        missing_required_skills=req_missing,
        missing_preferred_skills=pref_missing,
        recommendation=recommendation,
    )

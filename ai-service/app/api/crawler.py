from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.security import verify_internal_api_key
from app.services.crawler.base import NormalizedJob
from app.services.crawler.html_adapter import HtmlJobBoardAdapter

router = APIRouter(
    prefix="/internal/v1/crawler",
    tags=["Crawler"],
    dependencies=[Depends(verify_internal_api_key)],
)


class ScrapeRequest(BaseModel):
    source_name: str = Field(default="vn-jobboard", min_length=2, max_length=50)
    html_override: str | None = None
    limit: int = Field(default=20, ge=1, le=100)


class ScrapeResponse(BaseModel):
    source_name: str
    scraped_count: int
    jobs: list[NormalizedJob]


@router.post("/scrape", response_model=ScrapeResponse)
def run_scrape(payload: ScrapeRequest) -> ScrapeResponse:
    adapter = HtmlJobBoardAdapter(source_name=payload.source_name)
    jobs = adapter.scrape(html_override=payload.html_override, limit=payload.limit)
    return ScrapeResponse(
        source_name=payload.source_name,
        scraped_count=len(jobs),
        jobs=jobs,
    )

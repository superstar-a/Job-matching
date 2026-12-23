from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.security import verify_internal_api_key
from app.services.crawler.base import BaseJobCrawler, NormalizedJob
from app.services.crawler.html_adapter import HtmlJobBoardAdapter
from app.services.crawler.public_api_adapter import PublicJobApiAdapter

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


def resolve_adapter(source_name: str) -> BaseJobCrawler:
    normalized = source_name.strip().lower()
    if normalized == "remotive":
        return PublicJobApiAdapter(source_name="remotive")
    if normalized == "arbeitnow":
        return PublicJobApiAdapter(source_name="arbeitnow")
    if normalized == "uit-forum":
        return PublicJobApiAdapter(source_name="uit-forum")
    if normalized == "fit-hcmus":
        return PublicJobApiAdapter(source_name="fit-hcmus")
    return HtmlJobBoardAdapter(source_name=normalized)


@router.post("/scrape", response_model=ScrapeResponse)
def run_scrape(payload: ScrapeRequest) -> ScrapeResponse:
    adapter = resolve_adapter(payload.source_name)
    jobs = adapter.scrape(html_override=payload.html_override, limit=payload.limit)
    return ScrapeResponse(
        source_name=payload.source_name,
        scraped_count=len(jobs),
        jobs=jobs,
    )

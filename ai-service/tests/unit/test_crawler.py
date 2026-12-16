from app.services.crawler.html_adapter import HtmlJobBoardAdapter


def test_crawler_parses_sample_fixture() -> None:
    adapter = HtmlJobBoardAdapter(source_name="vn-jobboard")
    jobs = adapter.scrape()

    assert len(jobs) == 3
    assert jobs[0].external_id == "crawl-vn-001"
    assert jobs[0].work_mode == "HYBRID"
    assert "FastAPI" in jobs[0].required_skills
    assert jobs[0].salary_min == 22000000


def test_crawler_deduplicates_identical_external_ids() -> None:
    duplicate_html = """
    <article class="job-card"
      data-external-id="dup-1"
      data-company="Acme"
      data-work-mode="INVALID"
      data-salary-min="abc">
      <h2 class="job-title">Backend Dev</h2>
      <p class="job-desc">Build APIs</p>
      <p class="job-req">Python</p>
    </article>
    <article class="job-card" data-external-id="dup-1" data-company="Acme">
      <h2 class="job-title">Backend Dev Duplicate</h2>
    </article>
    """
    adapter = HtmlJobBoardAdapter(source_name="custom")
    jobs = adapter.parse_html(duplicate_html)

    assert len(jobs) == 1
    assert jobs[0].work_mode == "ONSITE"
    assert jobs[0].salary_min is None

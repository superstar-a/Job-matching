# 🗺️ 05 — Lộ Trình 6 Giai Đoạn & Bản Đồ Giải Thích Từng File (File Map)

Tài liệu này có 2 nhiệm vụ:
1. Theo dõi **lộ trình xây dựng từng giai đoạn** (mỗi giai đoạn đều có tiêu chí hoàn thành — *Definition of Done*).
2. Là **sổ tay "Bản đồ file"** được cập nhật liên tục sau mỗi giai đoạn để bạn tra cứu ngay bất kỳ file nào khi giảng viên đặt câu hỏi.

---

## 1. Lộ Trình Thực Hiện 6 Giai Đoạn

| Giai đoạn | Nhánh đề xuất | Mục tiêu cốt lõi | Tiêu chí hoàn thành (Definition of Done) | Trạng thái |
|---|---|---|---|---|
| **GĐ 0** | `docs/v2-architecture-foundation` | Chốt kiến trúc, ERD PostgreSQL, API/MLOps spec, quy chuẩn Git & CI/CD | Bộ tài liệu `docs/` hoàn chỉnh, nhánh `archive/v1-legacy` đã backup, bạn nắm rõ toàn bộ thiết kế | ✅ Hoàn thành |
| **GĐ 1** | `chore/v2-foundation-and-cicd` | Dựng sạch Monorepo v2: Docker Compose (PostgreSQL 16, Redis 7, RustFS, Frontend, Backend, AI) + Healthcheck + **CI/CD pipeline chuẩn doanh nghiệp** | `docker compose up` chạy đủ 6 container healthy; CI pass đầy đủ Lint, Typecheck, Unit Test, Integration Test (Postgres + Redis container), Security Scan (Gitleaks/Audit/Bandit/Trivy), Docker multi-stage build | ✅ Hoàn thành (PR #7) |
| **GĐ 2** | `feat/database-auth-rbac` | Khởi tạo Prisma schema PostgreSQL + migration đầu tiên + Auth (JWT + Refresh Token Cookie) + RBAC (`CANDIDATE`, `RECRUITER`, `ADMIN`) | Đăng ký/đăng nhập/refresh/logout/me hoạt động; Unit Test (≥ 75% cov) + Integration Test với PostgreSQL thật pass 100% | ✅ Hoàn thành (PR #8) |
| **GĐ 3** | `feat/jobs-companies-crawler` | Nghiệp vụ JD đầy đủ: Recruiter quản lý công ty & đăng JD + Tìm kiếm Full-Text trên PostgreSQL + Crawler Adapter chống trùng lặp (`upsert`) | CRUD Job + Search/Filter + Crawler parser; Integration Test xác minh phân quyền Recruiter & upsert không trùng | ✅ Hoàn thành |
| **GĐ 4** | `feat/cv-storage-ai-matching-colab` | Upload CV (PDF/DOCX) lên RustFS + Redis Queue (BullMQ) + AI Service parse CV & load model train từ **Google Colab** + Explainable Matching + Notebook Colab mẫu | Upload CV bất đồng bộ thành công; AI trả điểm khớp + kỹ năng khớp/thiếu; có notebook Colab chạy được ngay để bạn train model của riêng mình; Unit + Integration Test pass | ✅ Hoàn thành |
| **GĐ 5** | `feat/frontend-e2e-and-study-guide` | Hoàn thiện UI người dùng thật (Ứng viên, Recruiter, Admin) nối 100% API thật + **Playwright E2E Test** + CD Release + Bộ câu hỏi bảo vệ | Toàn bộ luồng chính pass E2E trên trình duyệt; CD build & push production images lên GHCR; hoàn tất File Map & tài liệu bảo vệ | ✅ Hoàn thành |

---

## 2. Hướng Phát Triển Tương Lai (Để Dùng Cho Người Dùng Thật)

Sau khi hoàn thành đồ án (6 giai đoạn trên), kiến trúc này cho phép bạn nâng cấp lên sản phẩm thật mà **không cần đập đi xây lại**:

1. **Tìm kiếm ngữ nghĩa nâng cao (`pgvector`)**: Bật extension `pgvector` ngay trên PostgreSQL để tìm việc theo ý nghĩa (VD: CV ghi *"xây dựng API bằng Express"* vẫn tìm ra JD *"Backend Node.js"* dù khác từ khóa).
2. **Triển khai Cloud với chi phí gần như 0đ → thấp**:
   - Đổi MinIO sang Cloudflare R2 / AWS S3 chỉ bằng 3 biến môi trường.
   - Đổi PostgreSQL local sang Supabase / Neon / VPS PostgreSQL.
   - Docker Production Image đã có sẵn trên GHCR, triển khai được lên bất kỳ VPS Linux nào.
3. **Tính năng sản phẩm thực tế**:
   - Thông báo realtime (WebSocket / Email SMTP khi có JD mới khớp > 80% hoặc khi Recruiter chuyển trạng thái phỏng vấn).
   - Gợi ý lộ trình học kỹ năng còn thiếu (Skill Gap Roadmap từ luật kết hợp Data Mining).
   - *(Mở rộng kỹ thuật)* Viết 1 CLI/Worker bằng **Rust** để tăng tốc crawler tốc độ cao nếu muốn nâng cấp hiệu năng & ghi điểm CV.

---

## 3. Bản Đồ Giải Thích Từng File (Living File Map)

> Mỗi khi tạo hoặc sửa file ở các giai đoạn tiếp theo, ta sẽ cập nhật ngay bảng này để bạn không bao giờ bị "mù file".

### Giai đoạn 0 — Tài liệu nền tảng (`docs/`)

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `docs/README.md` | Mục lục tổng & 4 nguyên tắc bất di bất dịch của dự án | Đây là điểm vào tài liệu, quy định cách nhóm phát triển và chuẩn chất lượng của toàn repo. |
| `docs/01-ARCHITECTURE.md` | Sơ đồ kiến trúc 6 container local, luồng chạy CV→AI, lý do chọn công nghệ & cây thư mục v2 | Giải thích tại sao tách Frontend/Backend/AI, tại sao thay AWS S3 bằng MinIO và SQL Server bằng PostgreSQL. |
| `docs/02-DATABASE-ERD.md` | Thiết kế 13 bảng PostgreSQL, khóa chính/ngoại, index, chống trùng crawler & cách chạy Prisma Migration | Chứng minh thiết kế CSDL chuẩn hóa, chống trùng lặp dữ liệu cào và tối ưu truy vấn bằng index & Full-Text Search. |
| `docs/03-API-AND-AI-SPEC.md` | Hợp đồng REST API `/api/v1`, bảo mật upload/ownership, Crawler Adapter & quy trình MLOps Google Colab | Giải thích cách tách biệt huấn luyện model trên Colab và chạy inference siêu nhẹ trên CPU local, kèm Explainable AI. |
| `docs/04-WORKFLOW-AND-CICD.md` | Quy trình Git PR, Conventional Commits, tháp test (Unit/Integration/E2E) & sơ đồ CI/CD DevSecOps | Chứng minh dự án áp dụng chuẩn doanh nghiệp: tự động kiểm tra code, test với DB thật, quét bảo mật và build Docker. |
| `docs/05-ROADMAP-AND-FILE-MAP.md` | Lộ trình 6 giai đoạn, định hướng sản phẩm thật & danh mục giải thích từng file | Dùng để quản lý tiến độ và đối chiếu nhanh nhiệm vụ của từng file trong mã nguồn. |

### Giai đoạn 1A — Hạ tầng Local với Docker Image Digest cố định

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `.env.example` | File mẫu khai báo toàn bộ biến môi trường local (không chứa mật khẩu production), commit lên Git để mọi thành viên copy thành `.env` | Giúp tách cấu hình khỏi mã nguồn theo chuẩn 12-Factor App, không lộ secrets lên Git. |
| `.env` *(gitignored)* | Biến môi trường chạy thật trên máy local | Đã được liệt kê trong `.gitignore` nên không bao giờ bị đẩy lên GitHub. |
| `docker-compose.yml` | Khởi chạy 3 container hạ tầng (**PostgreSQL 16.16**, **Redis 7.4.12**, **RustFS**) khóa cứng bằng `@sha256` digest, có `healthcheck`, `volumes`, `networks` và `no-new-privileges:true` | Khóa digest `@sha256` đảm bảo mọi máy và CI dùng chính xác cùng 1 bản image đến từng byte; `healthcheck` giúp các service phụ thuộc khởi động đúng thứ tự. |
| `docker-compose.test.yml` | Hạ tầng PostgreSQL (`:5433`) & Redis (`:6380`) lưu hoàn toàn trên RAM (`tmpfs`) phục vụ chạy Integration Test | Tách biệt hoàn toàn với DB dev để chạy test siêu nhanh và không bao giờ làm hỏng dữ liệu đang code. |

### Giai đoạn 1B & 1C — Khung Monorepo v2 + Enterprise CI/CD (PR #7)

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `.github/workflows/ci.yml` | CI chuẩn doanh nghiệp: Detect changes, Gitleaks secret scan, npm/pip audit, Bandit SAST, Ruff, Mypy, ESLint, Typecheck, Unit Test + Coverage Gate, Integration Test (PostgreSQL 16 + Redis 7), Multi-stage Docker Build + Trivy Scan & `CI Quality Gate` | Chứng minh mọi PR vào `main` đều qua đủ 5 lớp kiểm tra tự động: Bảo mật, Chất lượng code, Unit Test, Integration Test với DB thật và Container Scan. |
| `.github/workflows/cd.yml` | CD build & push 3 Production Docker Images lên GHCR gắn tag SHA & SemVer (kèm SSH deploy + smoke test tùy chọn) | Tách biệt rõ CI (kiểm tra) và CD (đóng gói/phát hành bản production). |
| `.github/dependabot.yml` | Tự động tạo PR vá lỗ hổng bảo mật thư viện hàng tuần (npm, pip, Docker, GitHub Actions) | Giữ phụ thuộc luôn an toàn trong vận hành thực tế. |
| `backend/src/config/env.validation.ts` | Kiểm tra toàn bộ biến môi trường ngay khi khởi động (Fail-fast) | Tránh server chạy với cấu hình thiếu/sai `DATABASE_URL` hay `REDIS_URL`. |
| `backend/src/common/interceptors/*` | `RequestIdInterceptor` gắn `X-Request-Id` truy vết xuyên suốt; `ResponseInterceptor` bọc JSON chuẩn `{ success, data, requestId }` | Chuẩn hóa hợp đồng API và giúp truy vết lỗi nhanh qua log. |
| `backend/src/common/filters/http-exception.filter.ts` | Bắt mọi exception (kể cả 404/500), giấu chi tiết nội bộ ở lỗi 500 và trả format lỗi thống nhất | Tránh rò rỉ stacktrace/SQL ra ngoài cho người dùng cuối. |
| `backend/src/common/logger/json-logger.service.ts` | Structured JSON Logger phục vụ production observability | Dễ tích hợp với ELK/Loki/Grafana khi triển khai thật. |
| `backend/src/prisma/*` & `backend/src/redis/*` | Module toàn cục kết nối PostgreSQL (Prisma) và Redis (`ioredis`) có graceful shutdown | Đảm bảo đóng kết nối sạch khi tắt container và dễ mock trong Unit Test. |
| `backend/src/modules/health/*` | Cung cấp `/health/live` (liveness) và `/health/ready` (kiểm tra thật PostgreSQL + Redis) | Docker Compose và CD dùng 2 endpoint này để biết service đã sẵn sàng nhận traffic chưa. |
| `backend/test/integration/health.integration.spec.ts` | Integration test gọi HTTP thật qua Supertest tới PostgreSQL 16 + Redis 7 container | Xác minh toàn bộ pipeline HTTP → Interceptor → Controller → Prisma/Redis hoạt động thật. |
| `backend/Dockerfile`, `ai-service/Dockerfile`, `frontend/Dockerfile` | Multi-stage Production Dockerfile khóa cứng `@sha256` base image, chạy bằng non-root user + có `HEALTHCHECK` | Ảnh nhẹ, không chứa devDependencies/source thừa, an toàn khi chạy production. |
| `ai-service/app/main.py` & `app/core/*` | Khung FastAPI có `lifespan` load model 1 lần, bảo vệ `/internal/v1/*` bằng `X-Internal-Api-Key` (`secrets.compare_digest`) | Tách biệt training trên Colab và inference nhẹ trên CPU local, chống truy cập trái phép vào AI Service. |
| `frontend/src/App.tsx`, `src/api/healthApi.ts`, `nginx.conf` | Khung React 19 + TypeScript + Tailwind v4 + Vitest + Nginx reverse proxy `/api` & `/health` sang Backend | Sẵn sàng cho người dùng thật với SPA routing & non-root Nginx. |

### Giai đoạn 2 — 13 Bảng PostgreSQL, Migration, Seed & Auth/RBAC (PR #8)

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `backend/prisma/schema.prisma` | Định nghĩa đầy đủ 13 bảng PostgreSQL (`users`, `refresh_tokens`, `candidate_profiles`, `companies`, `jobs`, `skills`, `job_skills`, `cvs`, `cv_skills`, `match_results`, `applications`, `saved_jobs`, `audit_logs`) kèm UUID, JSONB và Composite Index | Đây là bản thiết kế dữ liệu trung tâm khớp 1-1 với `docs/02-DATABASE-ERD.md`. |
| `backend/prisma/migrations/*/migration.sql` | File SQL migration có version & checksum do Prisma tự sinh | Chuẩn doanh nghiệp: chạy `prisma migrate deploy` an toàn trên CI/Production thay vì `db push`. |
| `backend/prisma/seed.ts` | Khởi tạo dữ liệu mẫu idempotent (`upsert`): 34 kỹ năng IT, 3 tài khoản demo (`Admin`, `Recruiter`, `Candidate`), 2 công ty và 5 JD mẫu | Giúp bật dự án lên là có ngay dữ liệu thật để kiểm thử & demo bảo vệ. |
| `backend/src/modules/auth/auth.service.ts` | Xử lý Đăng ký (`bcrypt` 10 rounds), Đăng nhập, **Refresh Token Rotation** (lưu SHA-256 hash trong DB) và **Reuse Detection** (thu hồi toàn bộ phiên nếu token cũ bị đánh cắp và dùng lại) + ghi `AuditLog` | Thể hiện kiến thức bảo mật Auth chuẩn doanh nghiệp (OWASP). |
| `backend/src/modules/auth/guards/*` | `JwtAuthGuard` xác thực Access Token + kiểm tra tài khoản `ACTIVE`; `RolesGuard` kiểm tra `@Roles(Role.ADMIN / RECRUITER / CANDIDATE)` | Tách rõ Authentication (bạn là ai) và Authorization (bạn có quyền làm gì). |
| `backend/src/modules/users/*` | Cập nhật `CandidateProfile` cho ứng viên + Quản trị danh sách và khóa/mở tài khoản dành riêng cho `ADMIN` (tự động thu hồi refresh token khi khóa) | Đảm bảo phân quyền RBAC và chặn Admin tự khóa chính mình. |
| `backend/test/integration/auth-rbac.integration.spec.ts` | Integration Test chạy trên PostgreSQL 16 + Redis 7 thật: kiểm tra toàn bộ vòng đời đăng ký, trùng email 409, rotation, reuse detection, RBAC 403 và khóa tài khoản | Chứng minh hệ thống Auth & RBAC hoạt động thật với CSDL, không chỉ mock. |

### Giai đoạn 3 — Companies, Jobs, Applications & Crawler Adapter (PR #29)

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `ai-service/app/services/crawler/*` | `BaseJobCrawler` (Strategy Pattern) + `HtmlJobBoardAdapter` (parse HTML không cần phụ thuộc nặng, lọc trùng theo `external_id`) + `sample_jobs.html` fixture cho CI | Tách biệt phần parse HTML thuần để test ổn định trên CI mà không phụ thuộc web ngoài. |
| `ai-service/app/api/crawler.py` | Endpoint nội bộ `POST /internal/v1/crawler/scrape` bảo vệ bằng `X-Internal-Api-Key` | Chỉ Backend Admin mới được kích hoạt cào JD. |
| `backend/src/modules/companies/*` | CRUD công ty cho `RECRUITER`/`ADMIN`, tự tạo `slug` chuẩn hóa không dấu tiếng Việt và kiểm tra quyền sở hữu (`ownerId`) | Mỗi nhà tuyển dụng chỉ quản lý công ty của mình. |
| `backend/src/modules/jobs/*` | Tìm kiếm/lọc việc làm (`q`, `workMode`, `location`, `skill`, `minSalary`, phân trang), CRUD JD + đồng bộ bảng `skills`, lưu việc làm (`saved_jobs`) và `POST /api/v1/admin/crawler/run` upsert theo `(source_name, external_id)` | Chứng minh 2 nguồn JD (`MANUAL` + `SCRAPED`) dùng chung 1 bảng `jobs` và chạy crawler nhiều lần không bao giờ tạo dữ liệu rác trùng lặp. |
| `backend/src/modules/applications/*` | Ứng viên nộp đơn (chống nộp trùng 409, chỉ được rút đơn `WITHDRAWN`), Recruiter xem danh sách ứng viên & cập nhật tiến độ (`REVIEWING → INTERVIEW → OFFER/REJECTED`) | Hoàn thiện trọn vẹn luồng tuyển dụng 2 chiều giữa Ứng viên và HR. |
| `backend/test/integration/jobs-applications.integration.spec.ts` | Integration Test trên PostgreSQL 16 thật kiểm chứng phân quyền sở hữu HR 403, tìm kiếm JD, nộp đơn trùng 409 và chạy crawler 2 lần liên tiếp không trùng | Khẳng định toàn bộ logic nghiệp vụ và ràng buộc CSDL hoạt động đúng thực tế. |

### Giai đoạn 4 — Upload CV (RustFS), BullMQ Queue, AI NLP/Matching & Google Colab Kit (PR #30)

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `backend/src/storage/storage.service.ts` | Client S3-compatible kết nối **RustFS** (`forcePathStyle: true`), tự tạo bucket `job-matching-cvs`, upload/download/delete file bằng UUID key | Dùng chuẩn giao thức S3 chạy 100% local, sau này lên AWS S3/R2 chỉ đổi biến môi trường. |
| `backend/src/modules/cvs/file-validation.util.ts` | Kiểm tra **Magic Bytes thật** (`%PDF-`, `PK\x03\x04`) và giới hạn ≤ 5MB trước khi lưu | Chặn giả mạo đuôi file (ví dụ đổi `.html`/`.exe` thành `.pdf`) và chống Path Traversal. |
| `backend/src/modules/cvs/cv-queue.service.ts` | Quản lý hàng đợi bất đồng bộ **BullMQ + Redis** (`cv-analysis`) với retry exponential backoff & graceful shutdown | Upload CV trả ngay `202 Accepted` không làm treo trình duyệt khi AI xử lý nặng. |
| `backend/src/modules/cvs/cvs.service.ts` | Điều phối lưu CV → đẩy queue → worker tải từ RustFS → gọi AI Service → lưu `cv_skills` & `match_results` kèm kiểm tra ownership 403 | Đảm bảo ứng viên A tuyệt đối không xem/xóa được CV chứa thông tin cá nhân của ứng viên B. |
| `ai-service/app/services/parser_service.py` | Đọc văn bản thuần từ file PDF (`pypdf`) và DOCX (`python-docx`) | Chuyển tài liệu nhị phân thành văn bản sạch cho tầng NLP. |
| `ai-service/app/services/nlp_service.py` | Bóc tách 34 kỹ năng IT song ngữ Anh–Việt (kèm từ đồng nghĩa), trích xuất số năm kinh nghiệm & **luật kết hợp gợi ý kỹ năng nên học thêm** | Thực thi trụ cột NLP & Khai phá quy luật (Association Rules) hoàn toàn local. |
| `ai-service/app/services/matcher_service.py` | Tính điểm phù hợp kết hợp TF-IDF Cosine + kỹ năng bắt buộc/ưu tiên + kinh nghiệm, tự động dùng model **`matcher.joblib` train từ Google Colab** nếu có & trả giải thích **Explainable AI** | Giải thích minh bạch vì sao đạt X% điểm (khớp gì, thiếu gì) thay vì "hộp đen". |
| `ai-service/training/train_job_matcher_colab.ipynb` & `train_model.py` | Notebook Google Colab và script huấn luyện `GradientBoostingRegressor`, đo MAE/R² và xuất `matcher.joblib` + `model_metadata.json` | Chứng minh quy trình MLOps tách biệt Training (Colab) và Inference (FastAPI CPU local). |

### Giai đoạn 5 — Frontend Hoàn Chỉnh, Playwright E2E & Sổ Tay Bảo Vệ (PR #31)

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `frontend/src/types.ts` | Toàn bộ kiểu TypeScript dùng chung cho User, Company, Job, CV, MatchResult, Application | Đảm bảo type-safety xuyên suốt UI, khớp 1-1 với JSON từ Backend. |
| `frontend/src/api/client.ts` | HTTP Client tự gắn JWT Bearer, tự động gọi `/auth/refresh` khi nhận 401 và chuẩn hóa lỗi `ApiError` | Người dùng không bị văng đăng nhập khi Access Token hết hạn 15 phút. |
| `frontend/src/api/endpoints.ts` | Nhóm hàm gọi API gọn sạch (`authApi`, `usersApi`, `companiesApi`, `jobsApi`, `cvsApi`, `applicationsApi`) | Tách biệt hoàn toàn tầng gọi mạng khỏi tầng giao diện React. |
| `frontend/src/features/auth/AuthView.tsx` | Màn hình Đăng nhập / Đăng ký (chọn Ứng viên hoặc HR) kèm nút điền nhanh tài khoản Demo | Thuận tiện khi bảo vệ đồ án và trải nghiệm thực tế. |
| `frontend/src/features/candidate/CandidatePortal.tsx` | Cổng Ứng viên 4 tab: Tìm việc/Lưu/Ứng tuyển, Upload CV + polling trạng thái AI + Explainable Match Breakdown, Job Tracker, Hồ sơ cá nhân | Hiển thị đầy đủ luồng nghiệp vụ ứng viên nối 100% dữ liệu thật. |
| `frontend/src/features/recruiter/RecruiterPortal.tsx` | Cổng Nhà tuyển dụng: Quản lý công ty, Đăng/xóa JD kèm kỹ năng, Duyệt & đổi trạng thái ứng viên | Khép kín luồng tuyển dụng 2 chiều với ứng viên. |
| `frontend/src/features/admin/AdminPortal.tsx` | Cổng Quản trị viên: Khóa/mở tài khoản, Kích hoạt AI Crawler chống trùng và xem `/health/ready` | Giúp Admin vận hành và kiểm tra sức khỏe hệ thống trực quan. |
| `frontend/e2e/full-flow.spec.ts` & `.github/workflows/e2e.yml` | Bộ kiểm thử **Playwright E2E** chạy trình duyệt Chromium thật trên toàn bộ 6 container Docker Compose | Hoàn thiện đỉnh cao nhất của Tháp Kiểm Thử (Unit → Integration → E2E). |
| `docs/06-DEFENSE-STUDY-GUIDE.md` | Sổ tay tự học trong 3 ngày, kịch bản Demo 5 phút và 20 câu hỏi phản biện thực tế của giảng viên | Tài liệu ôn tập giúp bạn nắm vững 100% dự án trước ngày bảo vệ. |

### Mở rộng — Auto-Scheduled Real Job Crawler (`feat/auto-scheduled-crawler`)

| Đường dẫn file | Mục đích tồn tại | Nếu giảng viên hỏi, trả lời ngắn gọn |
|---|---|---|
| `ai-service/app/services/crawler/public_api_adapter.py` | Adapter cào JD thật hợp pháp từ Public API (**Remotive** & **Arbeitnow**), tự lọc HTML và bóc kỹ năng IT bằng `nlp_service.py` (có fallback an toàn nếu mất mạng) | Cho thấy kiến trúc Strategy Pattern cực dễ mở rộng nguồn JD thật mà không phải sửa code Backend. |
| `backend/src/modules/jobs/crawler-scheduler.service.ts` | Đăng ký **BullMQ Repeatable Cron Job** trên Redis (`CRAWLER_CRON=0 */6 * * *`) tự động kéo & upsert JD mới nhất mỗi 6 tiếng, kèm `GET /api/v1/admin/crawler/schedule` | Đảm bảo hệ thống luôn có việc làm mới nhất tự động 24/7 và an toàn khi scale nhiều container Backend. |

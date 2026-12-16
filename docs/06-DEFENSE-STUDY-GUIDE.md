# 🎓 06 — Sổ Tay Tự Học Code & Ôn Bảo Vệ Đồ Án (Job-Matching v2)

Tài liệu này giúp bạn **hiểu tường tận 100% dự án trong 3 ngày** và **tự tin trả lời mọi câu hỏi phản biện** của giảng viên.

---

## 1. Lộ Trình Đọc Hiểu Toàn Bộ Dự Án Trong 3 Ngày

Đừng đọc code lan man — hãy đọc đúng thứ tự từ **Hạ tầng → Dữ liệu → Luồng API → AI → Giao diện**:

### Ngày 1: Hạ tầng Local, Database & Auth (Nắm bộ khung)
1. [docker-compose.yml](../docker-compose.yml) & [.env.example](../.env.example): Hiểu 6 container nói chuyện với nhau qua `job_matching_net` và lý do khóa `@sha256` digest.
2. [backend/prisma/schema.prisma](../backend/prisma/schema.prisma) & [backend/prisma/seed.ts](../backend/prisma/seed.ts): Nắm 13 bảng PostgreSQL và quan hệ khóa ngoại.
3. [backend/src/main.ts](../backend/src/main.ts) & [backend/src/app.module.ts](../backend/src/app.module.ts): Nắm điểm khởi chạy (Helmet, CORS, ValidationPipe, RequestIdInterceptor, ResponseInterceptor, GlobalHttpExceptionFilter).
4. [backend/src/modules/auth/auth.service.ts](../backend/src/modules/auth/auth.service.ts) & [guards/jwt-auth.guard.ts](../backend/src/modules/auth/guards/jwt-auth.guard.ts): Nắm luồng `bcrypt` + JWT Access Token + Refresh Token Rotation & Reuse Detection.

### Ngày 2: Nghiệp vụ Core, Upload CV (RustFS + BullMQ) & AI Service
5. [backend/src/modules/jobs/jobs.service.ts](../backend/src/modules/jobs/jobs.service.ts) & [applications.service.ts](../backend/src/modules/applications/applications.service.ts): Nắm tìm kiếm JD, ownership check và Crawler `upsert`.
6. [backend/src/modules/cvs/file-validation.util.ts](../backend/src/modules/cvs/file-validation.util.ts), [storage.service.ts](../backend/src/storage/storage.service.ts), [cv-queue.service.ts](../backend/src/modules/cvs/cv-queue.service.ts), [cvs.service.ts](../backend/src/modules/cvs/cvs.service.ts): Lần theo đúng 6 bước từ lúc bấm Upload CV đến khi AI trả điểm về DB.
7. [ai-service/app/main.py](../ai-service/app/main.py), [nlp_service.py](../ai-service/app/services/nlp_service.py), [matcher_service.py](../ai-service/app/services/matcher_service.py), [training/train_job_matcher_colab.ipynb](../ai-service/training/train_job_matcher_colab.ipynb): Hiểu cách tách biệt Training (Google Colab) và Inference (FastAPI CPU local).

### Ngày 3: Frontend, Testing Pyramid & CI/CD
8. [frontend/src/api/client.ts](../frontend/src/api/client.ts) & [frontend/src/App.tsx](../frontend/src/App.tsx): Hiểu cơ chế tự động refresh token khi gặp 401 và điều hướng 3 cổng theo `user.role`.
9. [backend/test/integration/cvs-matching.integration.spec.ts](../backend/test/integration/cvs-matching.integration.spec.ts) & [frontend/e2e/full-flow.spec.ts](../frontend/e2e/full-flow.spec.ts): Xem cách test thật trên DB + Redis + Trình duyệt.
10. [.github/workflows/ci.yml](../.github/workflows/ci.yml) & [.github/workflows/cd.yml](../.github/workflows/cd.yml): Nắm sơ đồ 7 job Enterprise CI & CD.

---

## 2. Kịch Bản Demo 5 Phút Ghi Điểm Tuyệt Đối Trước Hội Đồng

1. **Phút 1 — Hạ tầng & Sức khỏe hệ thống**: Mở Terminal gõ `docker compose ps` cho thầy cô thấy **6 container đều `(healthy)`** và tất cả image đều khóa `@sha256` digest. Mở `http://localhost:4000/api/docs` (Swagger) và `http://localhost:9001` (RustFS Console).
2. **Phút 2 — Cổng Ứng viên & Explainable AI**: Đăng nhập `candidate@student.local` → Tìm việc lọc theo kỹ năng → Upload 1 file CV PDF thật → chỉ cho hội đồng thấy CV chuyển `PENDING → PROCESSING → COMPLETED` nhờ BullMQ Redis Queue → xem **điểm Match % kèm kỹ năng khớp màu xanh / thiếu màu đỏ & gợi ý kỹ năng nên học thêm** → bấm **Ứng tuyển ngay**.
3. **Phút 3 — Cổng Nhà tuyển dụng (HR)**: Đăng xuất → đăng nhập `hr@techviet.local` → mở tin tuyển dụng vừa nhận hồ sơ → chuyển trạng thái ứng viên sang **`INTERVIEW`** kèm ghi chú.
4. **Phút 4 — Cổng Admin & Crawler chống trùng**: Đăng nhập `admin@jobmatching.local` → bấm **"Chạy Crawler đồng bộ JD ngay"** lần 1 (`tạo mới 3, cập nhật 0`) → bấm **lần 2** (`tạo mới 0, cập nhật chống trùng 3`) để chứng minh cơ chế idempotent upsert.
5. **Phút 5 — GitHub Actions CI/CD & Google Colab**: Mở tab **Pull Requests & Actions** trên GitHub cho thấy lịch sử các PR có đủ 7 job xanh (`Gitleaks`, `Audit`, `Bandit`, `Ruff`, `Mypy`, `Unit Test + Coverage`, `Integration Test PostgreSQL 16 + Redis 7`, `Docker Multi-stage + Trivy Scan`), và mở file `.ipynb` chứng minh quy trình train model trên Google Colab.

---

## 3. Bộ 20 Câu Hỏi Phản Biện Thực Tế Của Giảng Viên & Cách Trả Lời

### Nhóm 1 — Kiến Trúc & Hạ Tầng Local
1. **Hỏi**: *Tại sao em bỏ AWS S3 để dùng RustFS local?*
   **Trả lời**: RustFS là Object Storage mã nguồn mở (Apache 2.0) viết bằng Rust, chạy 100% local bằng Docker miễn phí nhưng tương thích chuẩn S3 API (`@aws-sdk/client-s3`). Khi lên Production Cloud (AWS S3 hoặc Cloudflare R2), em chỉ đổi 3 biến môi trường trong `.env` mà không cần sửa 1 dòng code nào.
2. **Hỏi**: *Khóa `@sha256` digest trong `docker-compose.yml` và `Dockerfile` để làm gì?*
   **Trả lời**: Tag như `:16-alpine` có thể thay đổi theo thời gian. Khóa bằng mã băm SHA-256 đảm bảo máy em, máy giảng viên và GitHub Actions CI tải chính xác đến từng byte cùng 1 bản image — chống lỗi môi trường và chống tấn công supply-chain.
3. **Hỏi**: *Tại sao em đổi từ SQL Server sang PostgreSQL 16?*
   **Trả lời**: PostgreSQL mã nguồn mở, chỉ tốn ~80MB RAM (so với ~2GB của SQL Server), khởi động trong 2 giây giúp Integration Test trên CI cực nhanh, lại hỗ trợ sẵn kiểu `JSONB` (lưu `explanation` của AI), Full-Text Search và sau này mở rộng `pgvector` cho Semantic Search.
4. **Hỏi**: *Tại sao Frontend production dùng Nginx trong Multi-stage Dockerfile thay vì chạy `vite dev`?*
   **Trả lời**: `vite dev` chỉ dành cho lập trình, nặng và kém bảo mật. Multi-stage build biên dịch React ra file tĩnh siêu gọn rồi chạy bằng **Nginx non-root**, đồng thời Nginx làm reverse proxy `/api` & `/health` thẳng sang `backend:4000` giúp tránh vấn đề CORS và che cổng nội bộ.

### Nhóm 2 — Bảo Mật & Cơ Sở Dữ Liệu
5. **Hỏi**: *Hệ thống xử lý Refresh Token thế nào nếu hacker đánh cắp được cookie?*
   **Trả lời**: Em dùng **Refresh Token Rotation + Reuse Detection** trong `auth.service.ts`: refresh token chỉ lưu dạng mã băm SHA-256 trong bảng `refresh_tokens` và đổi mới sau mỗi lần gọi `/auth/refresh`. Nếu token cũ (đã bị thu hồi) bị gửi lại, hệ thống lập tức thu hồi **toàn bộ phiên đăng nhập** của người dùng đó và ghi `REFRESH_TOKEN_REUSE_DETECTED` vào `audit_logs`.
6. **Hỏi**: *Nếu kẻ xấu đổi tên file `.exe` hoặc `.html` thành `cv.pdf` rồi upload thì sao?*
   **Trả lời**: File bị chặn ngay ở `file-validation.util.ts` vì em kiểm tra **Magic Bytes thực tế của nội dung file** (`%PDF-` cho PDF và `PK\x03\x04` cho DOCX), giới hạn kích thước ≤ 5MB và đổi tên lưu trên RustFS thành `cvs/{userId}/{uuid}.pdf` để chống Path Traversal.
7. **Hỏi**: *Làm sao đảm bảo Ứng viên A không xem trộm được CV của Ứng viên B?*
   **Trả lời**: Ngoài `JwtAuthGuard` và `RolesGuard`, mọi truy vấn trong `cvs.service.ts`, `jobs.service.ts`, `companies.service.ts`, `applications.service.ts` đều có **Ownership Check** (`resource.userId === currentUser.id`) và đã được kiểm chứng bằng Integration Test trả về `403 Forbidden`.
8. **Hỏi**: *Làm sao Crawler chạy nhiều lần không sinh ra các tin tuyển dụng trùng nhau?*
   **Trả lời**: Bảng `jobs` có ràng buộc duy nhất `UNIQUE(source_name, external_id)`. Khi cào lại, `jobs.service.ts` dùng lệnh `UPSERT` để cập nhật tin cũ thay vì `INSERT` mới.
9. **Hỏi**: *Tại sao em dùng `prisma migrate deploy` thay vì `prisma db push`?*
   **Trả lời**: `migrate dev/deploy` tạo file SQL có lịch sử version và mã kiểm tra checksum trong bảng `_prisma_migrations`, đảm bảo an toàn dữ liệu thật khi nâng cấp schema; còn `db push` chỉ nên dùng lúc thử nghiệm nhanh.

### Nhóm 3 — Bất Đồng Bộ, AI & Google Colab MLOps
10. **Hỏi**: *Tại sao Upload CV trả mã `202 Accepted` thay vì `200 OK`?*
    **Trả lời**: Vì đọc PDF/DOCX + chạy NLP + chấm điểm hàng loạt JD mất vài giây. Trả `202 Accepted` ngay lập tức và đẩy job vào **Redis Queue (BullMQ)** giúp API không bị treo, worker có cơ chế retry exponential backoff khi lỗi tạm thời và kiểm soát được tải CPU.
11. **Hỏi**: *Em train model AI trên Google Colab rồi làm sao ghép vào hệ thống chạy local không cần GPU?*
    **Trả lời**: Trong `ai-service/training/train_job_matcher_colab.ipynb`, em huấn luyện `GradientBoostingRegressor` trên Colab, đánh giá MAE/R² rồi xuất 2 file nhẹ (`matcher.joblib` + `model_metadata.json`). Đặt 2 file này vào `ai-service/models/`, khi FastAPI khởi động (`lifespan`), `ModelRegistry` load model lên RAM 1 lần duy nhất và dự đoán trong vài mili-giây trên CPU thường.
12. **Hỏi**: *Điểm Match % của em có phải "hộp đen" không?*
    **Trả lời**: Không, em thiết kế **Explainable AI** (`matcher_service.py`): ngoài điểm tổng 0–100%, hệ thống tách rõ 4 điểm thành phần (`required_skills_score`, `preferred_skills_score`, `semantic_similarity_score` bằng TF-IDF Cosine, `experience_fit_score`), liệt kê đúng kỹ năng đã khớp, kỹ năng bắt buộc còn thiếu và dùng luật kết hợp (`SKILL_ASSOCIATION_RULES`) gợi ý kỹ năng nên học thêm.
13. **Hỏi**: *Làm sao ngăn người ngoài gọi thẳng vào API nội bộ của AI Service?*
    **Trả lời**: Toàn bộ route `/internal/v1/*` đều yêu cầu header `X-Internal-Api-Key` và so sánh bằng `secrets.compare_digest` (chống Timing Attack) trong `ai-service/app/core/security.py`.

### Nhóm 4 — Testing & CI/CD Chuẩn Doanh Nghiệp
14. **Hỏi**: *Unit Test và Integration Test trong dự án em khác nhau ở điểm nào?*
    **Trả lời**: **Unit Test** (`src/**/*.spec.ts`, `tests/unit/`) mock hoàn toàn DB/Storage để test logic từng hàm siêu nhanh và ép ngưỡng Coverage ≥ 75%. **Integration Test** (`test/integration/*.integration.spec.ts`) khởi chạy **PostgreSQL 16 và Redis 7 thật trong Docker container** (kể cả trên GitHub Actions) để kiểm chứng HTTP request, Prisma SQL, BullMQ queue và ràng buộc CSDL thật.
15. **Hỏi**: *Tại sao cần thêm `docker-compose.test.yml` riêng?*
    **Trả lời**: Chạy cổng riêng (`5433`, `6380`) và dùng `tmpfs` (lưu trên RAM) để chạy test siêu nhanh mà tuyệt đối không làm hỏng dữ liệu đang phát triển ở DB dev (`5432`).
16. **Hỏi**: *Pipeline CI của em có những lớp bảo mật (DevSecOps) nào?*
    **Trả lời**: Gồm 4 lớp tự động: **Gitleaks** (chặn lộ secret/mật khẩu), **npm audit & pip-audit** (quét lỗ hổng thư viện), **Bandit SAST** (phân tích tĩnh mã Python), và **Trivy** (quét lỗ hổng trong Production Docker Image) + **Dependabot** tự tạo PR vá thư viện hàng tuần.
17. **Hỏi**: *Tại sao trong `ci.yml` em dùng `paths-filter`?*
    **Trả lời**: Vì dự án là Monorepo 3 service; chỉ sửa `frontend/` thì không cần tốn thời gian chạy lại test `ai-service/` hay `backend/`, giúp phản hồi PR nhanh hơn nhiều.
18. **Hỏi**: *CI và CD khác nhau thế nào trong repo của em?*
    **Trả lời**: `ci.yml` chạy trên mỗi Pull Request để kiểm định chất lượng (chỉ build test, không push). `cd.yml` chỉ chạy khi code đã xanh và được merge vào `main` (hoặc gắn tag `v*.*.*`) để build Production Image đẩy lên GHCR và sẵn sàng deploy SSH kèm smoke test `/health/ready`.
19. **Hỏi**: *Làm sao kiểm thử Crawler trên CI mà không bị fail nếu trang tuyển dụng đổi giao diện?*
    **Trả lời**: Em thiết kế Crawler theo **Strategy / Adapter Pattern** (`BaseJobCrawler`), tách hàm `parse_html()` thuần và kiểm thử trên file fixture `sample_jobs.html` nên CI chạy ổn định 100%, không phụ thuộc mạng ngoài.
20. **Hỏi**: *Hướng phát triển tiếp theo nếu đưa sản phẩm này cho người dùng thật?*
    **Trả lời**: (1) Bật extension `pgvector` ngay trên PostgreSQL để tìm kiếm ngữ nghĩa bằng Embedding tiếng Việt (PhoBERT/BGE-M3), (2) Thêm thông báo Realtime/Email khi có JD khớp > 80%, (3) Đổi biến môi trường RustFS sang Cloudflare R2/S3 và triển khai Production Images đã có sẵn trên GHCR lên VPS Linux.

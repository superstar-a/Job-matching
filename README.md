# ⚡ Job-Matching v2 — Nền Tảng Phân Tích CV & Gợi Ý Việc Làm Thông Minh

> **100% Local-First (Không dùng AWS) • Kiến trúc Microservices • Enterprise DevSecOps CI/CD • MLOps Google Colab → Local CPU**

---

## 🌟 1. Điểm Nổi Bật Của Hệ Thống

- **Chạy 100% Local bằng Docker Compose (6 container)**: PostgreSQL 16, Redis 7, **RustFS** (Object Storage chuẩn S3 viết bằng Rust thay AWS S3), NestJS Backend, FastAPI AI Service và React + Nginx Frontend — tất cả base image đều **khóa cứng bằng `@sha256` digest** và chạy **non-root**.
- **3 Cổng Nghiệp Vụ Hoàn Chỉnh**:
  - **Ứng viên (`CANDIDATE`)**: Tìm kiếm & lọc JD, lưu việc làm, upload CV (PDF/DOCX kiểm tra **Magic Bytes**), xử lý bất đồng bộ qua **Redis Queue (BullMQ)**, xem **Explainable AI Match Score** (giải thích rõ kỹ năng khớp/thiếu & luật kết hợp gợi ý kỹ năng nên học thêm), ứng tuyển & theo dõi trạng thái (Job Tracker).
  - **Nhà tuyển dụng (`RECRUITER`)**: Quản lý hồ sơ công ty, đăng/sửa/xóa JD kèm kỹ năng chuẩn hóa, xem & duyệt ứng viên (`REVIEWING → INTERVIEW → OFFER / REJECTED`).
  - **Quản trị viên (`ADMIN`)**: Quản lý tài khoản (khóa/mở khóa tự thu hồi session), chạy **AI Job Crawler** đồng bộ JD chống trùng lặp (`UPSERT` theo `(source_name, external_id)`), theo dõi `/health/ready`.
- **AI / MLOps Chuẩn Doanh Nghiệp**: Huấn luyện mô hình trên **Google Colab** ([train_job_matcher_colab.ipynb](./ai-service/training/train_job_matcher_colab.ipynb)) → xuất `matcher.joblib` + `model_metadata.json` thả vào `ai-service/models/` để FastAPI suy luận nhẹ trên CPU local.
- **CI/CD & Kiểm Thử Chuẩn Doanh Nghiệp**: Đủ **Unit Test** (Coverage Gate ≥ 75%), **Integration Test** (kết nối PostgreSQL 16 + Redis 7 thật trên GitHub Actions), **Playwright E2E Test**, **DevSecOps** (Gitleaks, `npm audit`, `pip-audit`, Bandit SAST, Trivy Container Scan), Dependabot và CD đẩy Production Docker Images lên GHCR.

---

## 🚀 2. Khởi Chạy Nhanh Trong 3 Lệnh (Local 100%)

### Yêu cầu
- **Docker Desktop** đang chạy (`docker --version`)
- **Git**

### Bước 1: Tạo file môi trường `.env`
```powershell
Copy-Item .env.example .env
```
*(Mở `.env` và điền mật khẩu/secret riêng của máy bạn thay cho các dòng `<replace_with_...>`.)*

### Bước 2: Khởi chạy toàn bộ 6 container
```powershell
docker compose up -d --build --wait
```

### Bước 3: Chạy Migration & Seed dữ liệu mẫu
```powershell
docker compose exec backend npx prisma migrate deploy
docker compose exec backend node dist/prisma/seed.js
```

### Truy cập hệ thống
| Dịch vụ | Địa chỉ | Ghi chú |
|---|---|---|
| 🖥️ **Web App (Frontend)** | http://localhost:3000 | Giao diện chính (Ứng viên / HR / Admin) |
| ⚡ **Backend Swagger API** | http://localhost:4000/api/docs | Tài liệu OpenAPI tương tác |
| 🤖 **AI Service Swagger** | http://localhost:8000/docs | FastAPI NLP, Matching & Crawler |
| 📦 **RustFS S3 Console** | http://localhost:9001 | Quản lý file CV đã upload (đăng nhập bằng `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY`) |
| 🗄️ **PostgreSQL 16** | `localhost:5432` | Kết nối bằng **DBeaver** (DB: `job_matching`) |

### Tài khoản Demo (sau khi chạy Seed — mật khẩu chung: `Password123!`)
- **Ứng viên**: `candidate@student.local`
- **Nhà tuyển dụng (HR)**: `hr@techviet.local`
- **Quản trị viên (Admin)**: `admin@jobmatching.local`

---

## 🧪 3. Chạy Kiểm Thử Cục Bộ (Giống Hệt GitHub CI)

```powershell
# 1. Backend Unit Test + Coverage
cd backend; npm run lint; npm run typecheck; npm run test

# 2. Backend Integration Test (PostgreSQL 16 + Redis 7 trên RAM, cổng riêng 5433/6380)
cd ..; docker compose -f docker-compose.test.yml up -d --wait
cd backend
$env:DATABASE_URL="postgresql://test_user:test_password@localhost:5433/job_matching_test?schema=public"
$env:REDIS_URL="redis://localhost:6380"
npx prisma migrate deploy; npm run test:integration
cd ..; docker compose -f docker-compose.test.yml down -v

# 3. AI Service Lint + Typecheck + SAST + Pytest
cd ai-service
.\.venv\Scripts\ruff.exe check .; .\.venv\Scripts\mypy.exe app
.\.venv\Scripts\bandit.exe -r app -c pyproject.toml
.\.venv\Scripts\pytest.exe tests/unit tests/integration

# 4. Frontend Lint + Typecheck + Vitest + Build
cd frontend; npm run lint; npm run typecheck; npm run test; npm run build
```

---

## 📚 4. Bộ Tài Liệu Tự Học & Bảo Vệ Đồ Án (`docs/`)

Toàn bộ kiến trúc, thiết kế bảng, quy trình CI/CD và sổ tay giải thích **từng file trong dự án** nằm tại [docs/README.md](./docs/README.md):
- [01-ARCHITECTURE.md](./docs/01-ARCHITECTURE.md) — Kiến trúc tổng thể & cây thư mục
- [02-DATABASE-ERD.md](./docs/02-DATABASE-ERD.md) — Thiết kế 13 bảng PostgreSQL & hướng dẫn DBeaver/Migration
- [03-API-AND-AI-SPEC.md](./docs/03-API-AND-AI-SPEC.md) — Chuẩn API `/api/v1`, bảo mật & MLOps Google Colab
- [04-WORKFLOW-AND-CICD.md](./docs/04-WORKFLOW-AND-CICD.md) — Quy trình Git PR, Testing Pyramid & DevSecOps CI/CD
- [05-ROADMAP-AND-FILE-MAP.md](./docs/05-ROADMAP-AND-FILE-MAP.md) — **Bản đồ giải thích từng file trong dự án**
- [06-DEFENSE-STUDY-GUIDE.md](./docs/06-DEFENSE-STUDY-GUIDE.md) — **Sổ tay tự học 3 ngày, kịch bản Demo 5 phút & 20 câu hỏi phản biện mẫu**

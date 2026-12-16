# 🚀 04 — Quy Trình Git, Chiến Lược Kiểm Thử & CI/CD Chuẩn Doanh Nghiệp

Tài liệu này là **quy định bắt buộc** cho quy trình làm việc hàng ngày và toàn bộ hệ thống kiểm thử tự động + CI/CD trên GitHub Actions.

---

## 1. Quy Trình Git & Quản Lý Nhánh (Trunk-Based + PR Flow)

1. **Các nhánh chính**:
   - `main`: Nhánh sản phẩm ổn định (Production-ready). **TUYỆT ĐỐI không commit/push trực tiếp lên `main`**.
   - `archive/v1-legacy`: Nhánh lưu trữ mã nguồn cũ để tham khảo, không phát triển tiếp.
   - Nhánh làm việc ngắn hạn (tách từ `main`):
     - `feat/<tên-tính-năng>` — thêm tính năng mới (VD: `feat/auth-jwt`, `feat/cv-upload-minio`)
     - `fix/<tên-lỗi>` — sửa lỗi (VD: `fix/jwt-refresh-cookie`)
     - `chore/<việc-hạ-tầng>` — Docker, CI/CD, thư viện (VD: `chore/v2-docker-ci-setup`)
     - `docs/<tài-liệu>` — cập nhật tài liệu trong `docs/`
     - `test/<phạm-vi>` — bổ sung test
2. **Quy chuẩn Commit Message (Conventional Commits)**:
   ```text
   <type>(<scope>): <mô tả ngắn gọn, rõ ràng>

   Ví dụ:
   feat(backend): add JWT authentication with refresh token rotation
   test(ai-service): add unit tests for PDF text extraction and skill matcher
   chore(ci): configure PostgreSQL service container for integration tests
   ```
3. **Quy tắc Pull Request & Branch Protection (bật trên GitHub Settings → Branches → `main`)**:
   - Bắt buộc tạo Pull Request vào `main`.
   - Bắt buộc **toàn bộ Status Checks của GitHub Actions CI đều PASS (xanh)** mới được bấm Merge.
   - Xóa nhánh feature sau khi merge để repo luôn gọn gàng.

---

## 2. Tháp Kiểm Thử Chuẩn Doanh Nghiệp (Testing Pyramid)

```mermaid
flowchart TB
    E2E["🔺 E2E Tests (Playwright)\nKiểm tra luồng người dùng thật trên trình duyệt\nSố lượng ít, độ tin cậy toàn trình cao"]
    INT["🟧 Integration Tests\nBackend + PostgreSQL thật + Redis thật + MinIO\nFastAPI TestClient + API hợp đồng\nKiểm tra tương tác giữa các tầng"]
    UNIT["🟩 Unit Tests\nJest (Backend) | Vitest (Frontend) | Pytest (AI Service)\nChạy siêu nhanh, mock dependency, test từng hàm/service"]

    E2E --> INT --> UNIT
```

### Quy định chi tiết từng tầng Test

| Tầng Test | Công cụ | Phạm vi kiểm thử bắt buộc | Ngưỡng chất lượng |
|---|---|---|---|
| **Unit Test** | Frontend: **Vitest + React Testing Library**<br>Backend: **Jest**<br>AI Service: **Pytest** | - Backend: Service logic, Guards, Pipes, Helpers (mock Prisma/Redis).<br>- AI Service: PDF/DOCX parser, NLP skill extractor, ML score formula, Crawler HTML parser.<br>- Frontend: Form validation, custom hooks, component trạng thái quan trọng. | Coverage tối thiểu **≥ 75%** ở các module nghiệp vụ lõi |
| **Integration Test** | Backend: **Jest + Supertest** kết nối **PostgreSQL 16 + Redis 7 thật** (Docker service containers)<br>AI Service: **Pytest + httpx/TestClient** | - Chạy `prisma migrate deploy` lên DB test sạch.<br>- Gọi HTTP thật: Đăng ký → Đăng nhập → Refresh Token → Tạo Job → Upload CV → Kiểm tra phân quyền 401/403 (user A không xem được CV của user B) → Kiểm tra dữ liệu thực tế ghi trong PostgreSQL. | **100% endpoint lõi** phải có Integration Test (cả happy path & error path) |
| **E2E Test** | **Playwright** | - Khởi chạy full stack bằng Docker Compose.<br>- Test luồng chính: Ứng viên đăng ký/đăng nhập → Upload CV → Xem danh sách gợi ý việc làm → Ứng tuyển; Recruiter đăng JD mới. | Chạy trên PR quan trọng & trước khi release |

---

## 3. Kiến Trúc CI/CD Pipeline Chuẩn Doanh Nghiệp (GitHub Actions)

### 3.1. CI Pipeline (`.github/workflows/ci.yml`) — Chạy trên mọi Push & Pull Request

```mermaid
flowchart LR
    TRIG["Push / Pull Request"] --> DETECT["1. Detect Changes\n& Commit/Secret Check"]

    DETECT --> SEC["2. Security Gate (DevSecOps)\n- Gitleaks (lộ secret)\n- npm audit & pip-audit\n- Bandit (Python SAST)"]

    DETECT --> FE["3a. Frontend CI\n- ESLint + Prettier\n- tsc --noEmit\n- Vitest Unit Test + Coverage\n- Vite Production Build"]

    DETECT --> BE["3b. Backend CI\n- Prisma Validate & Generate\n- ESLint + Typecheck\n- Jest Unit Test + Coverage\n- Jest Integration Test\n  (PostgreSQL 16 + Redis 7 container)\n- NestJS Build"]

    DETECT --> AI["3c. AI Service CI\n- Ruff Lint & Format Check\n- Mypy Typecheck\n- Pytest Unit Test + Coverage\n- Pytest Integration Test"]

    SEC --> DOCKER["4. Docker Build & Trivy Scan\n- Build Multi-stage Prod Images\n- Trivy quét lỗ hổng CRITICAL/HIGH"]
    FE --> DOCKER
    BE --> DOCKER
    AI --> DOCKER

    DOCKER --> GATE["5. CI Final Gate\nTất cả xanh -> Cho phép Merge PR"]
```

### 3.2. E2E Pipeline (`.github/workflows/e2e.yml`)
- Chạy khi PR vào `main` (hoặc kích hoạt thủ công `workflow_dispatch`):
  1. Dựng toàn bộ stack bằng `docker compose`.
  2. Chờ tất cả service báo `/health/ready` = `200 OK`.
  3. Chạy Playwright E2E test.
  4. Tự động lưu **Playwright HTML Report + Screenshot/Video khi lỗi** làm GitHub Actions Artifact để debug dễ dàng.

### 3.3. CD Pipeline (`.github/workflows/cd.yml`) — Chạy khi Merge vào `main` hoặc gắn Git Tag (`v*.*.*`)
1. Build **Multi-stage Production Docker Images** cho `frontend`, `backend`, `ai-service` (chạy bằng non-root user, kích thước nhỏ, bảo mật cao).
2. Gắn tag theo **Git SHA** và **Semantic Version** (`v1.0.0`, `latest`) → đẩy lên **GitHub Container Registry (GHCR)**.
3. *(Tùy chọn khi bạn có VPS sau này)*: Tự động SSH deploy, chạy `prisma migrate deploy`, gọi **Smoke Test** `/health/ready`, và **Rollback** về image tag trước nếu healthcheck thất bại.

---

## 4. Checklist Bắt Buộc Trước Khi Push Code (Chạy Local)

Trước khi `git push`, luôn kiểm tra tại local để tránh đỏ CI trên GitHub:

- **Backend**:
  ```powershell
  npm run lint
  npm run test              # Unit Tests
  npm run test:integration  # Integration Tests (cần Postgres + Redis test container)
  npm run build
  ```
- **Frontend**:
  ```powershell
  npm run lint
  npx tsc --noEmit
  npm run test              # Vitest Unit Tests
  npm run build
  ```
- **AI Service**:
  ```powershell
  ruff check .
  ruff format --check .
  pytest tests/unit tests/integration
  ```

# 🏛️ 01 — Kiến Trúc Tổng Thể & Cấu Trúc Dự Án

Tài liệu này giúp bạn trả lời trọn vẹn câu hỏi của giảng viên: **"Hệ thống của em gồm những thành phần nào, chúng giao tiếp với nhau ra sao, vì sao chọn công nghệ này và từng thư mục dùng để làm gì?"**

---

## 1. Sơ Đồ Kiến Trúc Hệ Thống (100% Local via Docker)

```mermaid
flowchart LR
    User["Người dùng\n(Ứng viên / HR / Admin)"] --> FE["Frontend\nReact + Vite + TS\n:3000"]

    FE -->|"REST API (/api/v1)\nJWT + HttpOnly Cookie"| BE["Backend API Gateway\nNestJS + Prisma\n:4000"]

    BE -->|"SQL + Full-Text Search"| PG[("PostgreSQL 16\n:5432")]
    BE -->|"Upload/Download CV\n(S3-compatible API)"| STORAGE[("RustFS Storage (Rust)\n:9000 / Console :9001")]
    BE -->|"Cache + Async Job Queue\n(BullMQ)"| REDIS[("Redis 7\n:6379")]

    BE -->|"HTTP nội bộ\n(Extract CV / Match Score)"| AI["AI & Crawler Service\nFastAPI + Python\n:8000"]
    AI -->|"Đọc file CV PDF/DOCX"| STORAGE
    AI -->|"Load Model từ Colab\n(.onnx / .joblib)"| MODEL[("Local Models\nai-service/models/")]
```

### Luồng chạy thực tế (ví dụ Ứng viên upload CV để gợi ý việc làm):
1. **Frontend** gửi file CV (`multipart/form-data`) lên **Backend** (`POST /api/v1/cvs`).
2. **Backend** kiểm tra bảo mật file (định dạng thật PDF/DOCX, dung lượng ≤ 5MB), đổi tên file ngẫu nhiên (UUID), lưu lên **MinIO** và ghi bản ghi trạng thái `PENDING` vào **PostgreSQL**.
3. **Backend** đẩy 1 tác vụ vào **Redis Queue (BullMQ)** rồi trả ngay `202 Accepted` cho Frontend (người dùng không bị treo trình duyệt).
4. **Worker của Backend** lấy tác vụ từ Redis, gọi sang **AI Service** (`POST /internal/v1/cv/analyze`) kèm đường dẫn file trong MinIO.
5. **AI Service** tải file từ MinIO → trích xuất văn bản → dùng NLP/Model (đã train trên Google Colab) bóc tách kỹ năng, số năm kinh nghiệm và tính điểm phù hợp (**Match Score + Giải thích**) với các Job đang mở → trả JSON kết quả về Backend.
6. **Backend** lưu kết quả vào **PostgreSQL**, đổi trạng thái CV sang `COMPLETED`. Frontend hiển thị danh sách công việc gợi ý kèm lý do khớp/thiếu kỹ năng.

---

## 2. Lý Do Chọn Công Nghệ (Phục vụ trả lời phản biện)

| Thành phần | Công nghệ chọn | Thay thế cho v1 / AWS | Lý do kỹ thuật (trả lời giảng viên) |
|---|---|---|---|
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS | Giữ nguyên | Tốc độ build nhanh, hệ sinh thái lớn, TypeScript bắt lỗi kiểu dữ liệu ngay lúc compile. |
| **Backend** | NestJS + TypeScript + Prisma ORM | Giữ nguyên | Kiến trúc Modular chuẩn doanh nghiệp (Controller → Service → Repository/Prisma), hỗ trợ DI cực tốt để viết Unit Test & Integration Test. |
| **Database** | **PostgreSQL 16** | Thay MS SQL Server | Nhẹ (~80MB RAM vs ~2GB SQL Server), mã nguồn mở miễn phí, khởi chạy cực nhanh trên GitHub Actions CI, có sẵn Full-Text Search, JSONB và `pgvector`. |
| **Object Storage** | **RustFS** (viết bằng Rust) | Thay **AWS S3** (và MinIO) | Mã nguồn mở Apache 2.0, chạy 100% local bằng Docker, tuân thủ chuẩn S3 API (có Web Console `:9001`). Sau này lên AWS/Cloudflare R2 chỉ đổi 3 biến môi trường, không sửa code. |
| **Cache & Queue** | **Redis 7** | Bổ sung mới | Lưu cache truy vấn nặng, quản lý hàng đợi xử lý CV bất đồng bộ (BullMQ) và làm bộ đếm Rate Limiting chống spam. |
| **AI & Crawler** | Python + FastAPI + Scikit-learn/ONNX | Thay **AWS Comprehend** | Tách biệt Training (Google Colab GPU) và Inference (FastAPI CPU local). FastAPI nhanh, sinh Swagger tự động và validate dữ liệu bằng Pydantic. |

---

## 3. Cấu Trúc Thư Mục Mục Tiêu (Job-Matching v2)

```text
Job-matching/
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                 # CI chuẩn doanh nghiệp: Lint, Typecheck, Unit, Integration, Security, Docker
│   │   ├── e2e.yml                # Chạy E2E Test (Playwright) toàn hệ thống
│   │   └── cd.yml                 # Build Production Images -> Push GHCR -> Release/Deploy
│   └── dependabot.yml             # Tự động kiểm tra cập nhật bảo mật thư viện
│
├── docs/                          # Toàn bộ thiết kế, quy chuẩn, sơ đồ & bản đồ file
│
├── frontend/                      # Ứng dụng Web (React + Vite + TypeScript)
│   ├── src/
│   │   ├── api/                   # Giao tiếp HTTP với Backend (Axios/Fetch client + interceptors)
│   │   ├── features/              # Tổ chức theo tính năng (auth, jobs, cv, matching, recruiter, admin)
│   │   ├── components/            # UI tái sử dụng (Button, Modal, Table, Loading...)
│   │   ├── hooks/                 # Custom React hooks
│   │   ├── routes/                # Định tuyến & bảo vệ route theo vai trò (RoleGuard)
│   │   └── test/                  # Unit/Component tests (Vitest + React Testing Library)
│   ├── e2e/                       # End-to-End tests (Playwright)
│   ├── Dockerfile                 # Multi-stage build cho Production (Nginx + non-root)
│   └── Dockerfile.dev             # Môi trường dev có Hot Reload
│
├── backend/                       # API Gateway & Business Logic (NestJS + Prisma)
│   ├── prisma/
│   │   ├── schema.prisma          # Định nghĩa bảng PostgreSQL
│   │   ├── migrations/            # Lịch sử migration có version (tuyệt đối không sửa tay file cũ)
│   │   └── seed.ts                # Dữ liệu mẫu khởi tạo (Roles, Admin, Skills, Sample Jobs)
│   ├── src/
│   │   ├── common/                # Guards, Filters, Interceptors, Decorators, Logger dùng chung
│   │   ├── config/                # Validate biến môi trường (Joi/Zod) ngay khi khởi động
│   │   ├── modules/
│   │   │   ├── health/            # /health/live & /health/ready kiểm tra DB, Redis, MinIO, AI
│   │   │   ├── auth/              # Đăng ký, đăng nhập, JWT, Refresh Token rotation
│   │   │   ├── users/             # Quản lý tài khoản & hồ sơ ứng viên
│   │   │   ├── companies/         # Quản lý thông tin doanh nghiệp (cho Recruiter)
│   │   │   ├── jobs/              # CRUD JD, tìm kiếm Full-Text, đồng bộ dữ liệu từ Crawler
│   │   │   ├── cvs/               # Upload CV lên MinIO, đẩy Redis Queue, theo dõi trạng thái
│   │   │   ├── matching/          # Gọi AI Service, lưu & trả điểm phù hợp có giải thích
│   │   │   └── applications/      # Ứng tuyển & theo dõi trạng thái hồ sơ (Job Tracker)
│   │   ├── prisma/                # PrismaService kết nối PostgreSQL
│   │   └── main.ts                # Điểm khởi chạy ứng dụng (Helmet, CORS, Swagger, ValidationPipe)
│   ├── test/
│   │   ├── integration/           # Integration Tests chạy với PostgreSQL + Redis thật
│   │   └── jest-integration.json  # Cấu hình Jest riêng cho Integration Test
│   ├── Dockerfile                 # Multi-stage Production Dockerfile (non-root)
│   └── Dockerfile.dev             # Dev Dockerfile
│
├── ai-service/                    # Microservice AI, NLP & Crawler (FastAPI)
│   ├── app/
│   │   ├── api/                   # Định nghĩa HTTP routes (/health, /internal/v1/...)
│   │   ├── core/                  # Config, Logging, Model Loader (load 1 lần khi startup)
│   │   ├── schemas/               # Pydantic request/response models (hợp đồng dữ liệu)
│   │   ├── services/
│   │   │   ├── parser_service.py  # Đọc văn bản từ PDF/DOCX
│   │   │   ├── nlp_service.py     # Trích xuất kỹ năng, năm kinh nghiệm
│   │   │   ├── matcher_service.py # Chạy model ML (.onnx/.joblib) + giải thích điểm số
│   │   │   ├── storage_service.py # Tải file CV từ MinIO local
│   │   │   └── crawler/           # Kiến trúc Plugin/Adapter cho từng nguồn tin tuyển dụng
│   │   └── main.py                # Khởi tạo FastAPI app & lifespan
│   ├── training/                  # Notebook Google Colab (.ipynb) + script đánh giá model
│   ├── models/                    # Chứa model weights (.onnx/.joblib) — gitignore file nặng, giữ metadata
│   ├── tests/
│   │   ├── unit/                  # Pytest unit tests (parser, NLP, matcher, crawler HTML parser)
│   │   └── integration/           # Pytest integration tests (FastAPI TestClient + MinIO/API)
│   ├── Dockerfile                 # Multi-stage Production Dockerfile (non-root)
│   └── pyproject.toml             # Quản lý cấu hình Ruff, Pytest, Coverage, Mypy
│
├── docker-compose.yml             # Chạy toàn bộ hệ thống Local Dev (6 container có healthcheck)
├── docker-compose.test.yml        # Hạ tầng gọn nhẹ phục vụ chạy Integration Test local
├── .env.example                   # Mẫu biến môi trường (KHÔNG chứa mật khẩu thật)
└── README.md                      # Hướng dẫn tổng quan & Quick Start
```

---

## 4. Câu Hỏi Phản Biện Mẫu (Chuẩn Bị Cho Bảo Vệ)

1. **Hỏi**: *Tại sao em phải tách riêng `backend` (NestJS) và `ai-service` (FastAPI) mà không viết chung 1 project?*
   **Trả lời**: Vì Backend xử lý nghiệp vụ web, xác thực, phân quyền và quản lý giao dịch CSDL rất mạnh với TypeScript/NestJS; trong khi AI/ML và NLP dùng hệ sinh thái Python (Scikit-learn, ONNX, PyMuPDF, BeautifulSoup). Tách 2 service giúp mỗi bên dùng đúng ngôn ngữ tối ưu, dễ mở rộng độc lập và không làm nghẽn luồng web khi AI xử lý nặng.
2. **Hỏi**: *Vì sao dùng MinIO thay vì lưu file CV thẳng vào thư mục trên máy chủ Backend?*
   **Trả lời**: Lưu trực tiếp trên disk của Backend khiến `ai-service` khó truy cập khi tách container, khó backup và khó mở rộng nhiều bản sao Backend. MinIO chạy 100% local qua Docker nhưng tuân thủ chuẩn S3 API, tách biệt hoàn toàn dữ liệu file khỏi code ứng dụng.
3. **Hỏi**: *Nếu có 50 người cùng lúc upload CV thì hệ thống có bị treo không?*
   **Trả lời**: Không, vì Backend không bắt request HTTP chờ AI chạy xong mà đẩy tác vụ vào hàng đợi **Redis (BullMQ)** và trả ngay trạng thái `PENDING`. Worker xử lý tuần tự/kiểm soát độ đồng thời, đảm bảo hệ thống không quá tải RAM/CPU.

# 🔌 03 — Hợp Đồng API, Crawler & Quy Trình AI/MLOps (Google Colab → Local)

Tài liệu này quy định chuẩn thiết kế API giữa Frontend ↔ Backend ↔ AI Service, thiết kế bảo mật, kiến trúc Crawler và quy trình đưa mô hình AI huấn luyện trên **Google Colab** vào chạy **100% local**.

---

## 1. Chuẩn Thiết Kế REST API (Backend — NestJS)

### 1.1. Quy tắc chung
- **Versioning**: Mọi API công khai có tiền tố `/api/v1/...`.
- **Healthcheck** (không qua Auth):
  - `GET /health/live` — Kiểm tra tiến trình còn sống (Liveness).
  - `GET /health/ready` — Kiểm tra kết nối PostgreSQL, Redis, MinIO và AI Service (Readiness).
- **Format phản hồi thống nhất (Envelope)**:
  - **Thành công**:
    ```json
    {
      "success": true,
      "data": { "...": "..." },
      "meta": { "page": 1, "limit": 20, "total": 125, "totalPages": 7 },
      "requestId": "req_01J..."
    }
    ```
  - **Lỗi (RFC-friendly)**:
    ```json
    {
      "success": false,
      "error": {
        "code": "CV_INVALID_FILE_TYPE",
        "message": "Chỉ hỗ trợ tệp PDF hoặc DOCX dưới 5MB.",
        "details": []
      },
      "requestId": "req_01J..."
    }
    ```
- **Validation**: Sử dụng `class-validator` + `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` để tự động chặn field lạ.

### 1.2. Danh sách nhóm Endpoint chính

| Nhóm | Endpoint tiêu biểu | Quyền truy cập | Mô tả |
|---|---|---|---|
| **Auth** | `POST /api/v1/auth/register`, `login`, `refresh`, `logout`, `GET /me` | Public / Authenticated | JWT Access Token (15p) + Refresh Token Rotation (HttpOnly Cookie, 7 ngày) |
| **Companies** | `POST/GET/PATCH /api/v1/companies` | `RECRUITER`, `ADMIN` | Nhà tuyển dụng tạo/cập nhật hồ sơ công ty |
| **Jobs** | `GET /api/v1/jobs`, `GET /api/v1/jobs/:id` | Public | Tìm kiếm Full-Text, lọc theo kỹ năng, mức lương, hình thức làm việc, phân trang |
| **Jobs (HR)** | `POST/PATCH/DELETE /api/v1/jobs` | `RECRUITER` (chủ tin), `ADMIN` | Đăng/sửa/đóng tin tuyển dụng (`source_type = MANUAL`) |
| **Crawler** | `POST /api/v1/admin/crawler/run`, `GET /status` | `ADMIN` | Kích hoạt hoặc xem lịch sử cào JD (`source_type = SCRAPED`) |
| **CVs** | `POST /api/v1/cvs`, `GET /api/v1/cvs`, `GET /api/v1/cvs/:id`, `DELETE /api/v1/cvs/:id` | `CANDIDATE` (chỉ CV của mình) | Upload CV → MinIO → đẩy Redis Queue xử lý bất đồng bộ |
| **Matching** | `GET /api/v1/cvs/:id/matches`, `POST /api/v1/cvs/:id/rematch` | `CANDIDATE` (chủ CV) | Lấy danh sách việc làm gợi ý theo điểm phù hợp + giải thích chi tiết |
| **Applications** | `POST /api/v1/applications`, `GET /api/v1/applications/me`, `PATCH /api/v1/applications/:id/status` | `CANDIDATE` / `RECRUITER` | Ứng tuyển & theo dõi tiến độ tuyển dụng |

### 1.3. Quy định Bảo mật Bắt buộc
1. **Ownership Check**: Mọi thao tác đọc/sửa/xóa trên `CV`, `Application`, `Job` phải kiểm tra `resource.userId === currentUser.id` (trừ `ADMIN`).
2. **Bảo mật File Upload**: Không tin vào đuôi `.pdf` do client gửi; phải kiểm tra **magic bytes** (`%PDF-` cho PDF, `PK\x03\x04` cho DOCX), giới hạn kích thước ≤ 5MB, đặt tên lưu trên MinIO bằng UUID (`cvs/{userId}/{uuid}.pdf`).
3. **Chống lạm dụng**: `Helmet` security headers, Rate Limiting (ví dụ: login tối đa 10 lần/phút/IP, upload CV tối đa 5 lần/phút/user), mã hóa mật khẩu bằng `bcrypt` (cost ≥ 10), hash Refresh Token trước khi lưu DB.
4. **Bảo vệ giao tiếp nội bộ Backend ↔ AI Service**: Header nội bộ `X-Internal-Api-Key` để ngăn truy cập trái phép từ bên ngoài vào `ai-service`.

---

## 2. Thiết Kế AI Service & Quy Trình MLOps (Google Colab → Local)

### 2.1. Tách biệt Training và Inference (Chuẩn Doanh Nghiệp)

```mermaid
flowchart LR
    subgraph Colab["1. Training trên Google Colab (GPU miễn phí)"]
        DS["Dataset CV - JD\n(Labeled Pairs)"] --> NB["Notebook huấn luyện\nai-service/training/*.ipynb"]
        NB --> EVAL["Đánh giá Model\nAccuracy / F1 / ROC-AUC"]
        EVAL --> EXP["Xuất Artifact\nmatcher_v1.joblib / .onnx\n+ model_metadata.json"]
    end

    subgraph Local["2. Inference 100% Local (CPU thường)"]
        EXP -->|"Tải về đặt vào\nai-service/models/"| LOADER["FastAPI Lifespan\nLoad model 1 lần khi startup"]
        LOADER --> API["POST /internal/v1/match\nDự đoán trong ~20-50ms"]
    end
```

### 2.2. Hợp đồng Model Artifact (Bắt buộc để dễ nâng cấp model)
Mỗi phiên bản model bạn xuất từ Google Colab phải gồm 2 tệp đặt trong `ai-service/models/`:
1. **File weights**: `matcher.joblib` (Scikit-learn Pipeline: TF-IDF + Classifier/Regressor) hoặc `matcher.onnx` (ONNX Runtime cho PyTorch/Sentence-Transformers — cực nhẹ, không cần cài PyTorch nặng trên máy local).
2. **File metadata (`model_metadata.json`)**:
   ```json
   {
     "model_name": "job-matcher",
     "model_version": "v1.0.0",
     "trained_at": "2026-12-20T10:00:00Z",
     "framework": "scikit-learn",
     "metrics": { "f1_score": 0.86, "roc_auc": 0.91 },
     "features": ["skill_jaccard", "tfidf_cosine", "exp_gap", "required_skill_coverage"]
   }
   ```
3. **Cơ chế Fallback an toàn cho CI**: Nếu trong môi trường GitHub Actions CI không tải file weights lớn, `ai-service` vẫn hỗ trợ chế độ **baseline rule + TF-IDF** nhẹ để toàn bộ Unit Test & Integration Test chạy xanh 100%, đồng thời có test xác minh khả năng load file model chuẩn.

### 2.3. Giải thích điểm số (Explainable AI — Ghi điểm cao khi bảo vệ)
Kết quả trả về từ `POST /internal/v1/match` **không chỉ có 1 con số**, mà luôn gồm cấu trúc giải thích rõ ràng:
```json
{
  "model_version": "v1.0.0",
  "match_score": 84.5,
  "breakdown": {
    "required_skills_score": 80.0,
    "semantic_similarity_score": 88.2,
    "experience_fit_score": 90.0
  },
  "matched_skills": ["TypeScript", "NestJS", "PostgreSQL", "Docker"],
  "missing_required_skills": ["Redis"],
  "missing_preferred_skills": ["Kubernetes"],
  "recommendation": "HIGH_FIT"
}
```

### 2.4. Kiến Trúc Crawler (Kết hợp nguồn dữ liệu cào + Chống lỗi CI)
- Xây dựng theo mẫu **Strategy / Adapter Pattern** trong `ai-service/app/services/crawler/`:
  - `base.py`: Interface `BaseJobCrawler` định nghĩa chuẩn `fetch_html()` và `parse_html() -> list[NormalizedJob]`.
  - `sample_adapter.py` / `topcv_adapter.py` / `itviec_adapter.py`: Cài đặt riêng cho từng nguồn.
- **Tôn trọng nguồn web**: Có `rate_limit` (delay giữa các request), `User-Agent` rõ ràng, timeout và retry có giới hạn.
- **Kiểm thử an toàn**: Unit/Integration Test chỉ test hàm `parse_html()` trên các file HTML mẫu lưu trong `ai-service/tests/fixtures/`, đảm bảo CI không bao giờ fail ngẫu nhiên do lỗi mạng.

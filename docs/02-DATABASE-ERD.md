# 🗄️ 02 — Thiết Kế Cơ Sở Dữ Liệu PostgreSQL & ERD

Tài liệu này mô tả thiết kế dữ liệu cho **Job-Matching v2** trên **PostgreSQL 16** kết hợp **Prisma ORM**, đồng thời hướng dẫn cách bạn sử dụng và thao tác với PostgreSQL trên máy cá nhân.

---

## 1. Sơ Đồ Quan Hệ Thực Thể (ERD)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "has"
    users ||--o| candidate_profiles : "has"
    users ||--o{ companies : "owns (Recruiter)"
    users ||--o{ cvs : "uploads"
    users ||--o{ applications : "submits"
    users ||--o{ saved_jobs : "bookmarks"
    users ||--o{ audit_logs : "generates"

    companies ||--o{ jobs : "posts"
    jobs ||--o{ job_skills : "requires"
    skills ||--o{ job_skills : "referenced_in"
    cvs ||--o{ cv_skills : "extracted"
    skills ||--o{ cv_skills : "referenced_in"

    cvs ||--o{ match_results : "evaluated_in"
    jobs ||--o{ match_results : "matched_with"
    jobs ||--o{ applications : "receives"
    cvs ||--o{ applications : "attached_to"
    jobs ||--o{ saved_jobs : "saved_by"

    users {
        uuid id PK
        string email UK
        string full_name
        string password_hash
        enum role "CANDIDATE | RECRUITER | ADMIN"
        enum status "ACTIVE | SUSPENDED"
        timestamp created_at
        timestamp updated_at
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        string user_agent
        string ip_address
        boolean is_revoked
        timestamp expires_at
        timestamp created_at
    }

    candidate_profiles {
        uuid id PK
        uuid user_id FK_UK
        string headline
        int years_experience
        string location
        int expected_salary_min
        int expected_salary_max
        timestamp updated_at
    }

    companies {
        uuid id PK
        uuid owner_id FK "nullable cho công ty từ crawler"
        string name
        string slug UK
        string website
        string location
        text description
        timestamp created_at
    }

    jobs {
        uuid id PK
        uuid company_id FK
        uuid created_by_id FK "nullable nếu là SCRAPED"
        string title
        text description
        text requirements
        string location
        enum work_mode "ONSITE | HYBRID | REMOTE"
        int salary_min
        int salary_max
        string currency "VND | USD"
        int min_years_exp
        enum source_type "MANUAL | SCRAPED"
        string source_name "topcv | itviec | internal"
        string external_id "chống trùng lặp khi cào"
        string source_url
        enum status "DRAFT | PUBLISHED | CLOSED"
        timestamp published_at
        timestamp expires_at
        timestamp created_at
        timestamp updated_at
    }

    skills {
        int id PK
        string name UK "React, NestJS, Python..."
        string normalized_name UK "react, nestjs, python"
        string category "LANGUAGE | FRAMEWORK | DATABASE | TOOL | SOFT_SKILL"
    }

    job_skills {
        uuid job_id PK_FK
        int skill_id PK_FK
        boolean is_required "true=bắt buộc, false=ưu tiên"
    }

    cvs {
        uuid id PK
        uuid user_id FK
        string original_filename
        string storage_key UK "path trên MinIO"
        string mime_type
        int file_size_bytes
        text extracted_text
        jsonb parsed_metadata "học vấn, kinh nghiệm, tóm tắt"
        enum parse_status "PENDING | PROCESSING | COMPLETED | FAILED"
        string error_message
        boolean is_primary
        timestamp created_at
        timestamp updated_at
    }

    cv_skills {
        uuid cv_id PK_FK
        int skill_id PK_FK
        float confidence "độ tin cậy 0.0 - 1.0"
    }

    match_results {
        uuid id PK
        uuid cv_id FK
        uuid job_id FK
        float match_score "0.0 - 100.0"
        string model_version "ví dụ: matcher-v1.0"
        jsonb explanation "matched_skills, missing_skills, breakdown"
        timestamp calculated_at
    }

    applications {
        uuid id PK
        uuid user_id FK
        uuid job_id FK
        uuid cv_id FK
        enum status "APPLIED | REVIEWING | INTERVIEW | OFFER | REJECTED | WITHDRAWN"
        text cover_letter
        text recruiter_note
        timestamp applied_at
        timestamp updated_at
    }

    saved_jobs {
        uuid user_id PK_FK
        uuid job_id PK_FK
        timestamp created_at
    }

    audit_logs {
        bigint id PK
        uuid user_id FK
        string action "LOGIN_SUCCESS | CV_UPLOADED | JOB_CREATED..."
        string resource_type
        string resource_id
        string ip_address
        jsonb metadata
        timestamp created_at
    }
```

---

## 2. Các Quyết Định Thiết Kế Quan Trọng (Để Trả Lời Giảng Viên)

1. **Tại sao dùng `UUID` làm khóa chính cho `users`, `jobs`, `cvs` nhưng dùng `INT` cho `skills`?**
   - `UUID` cho các thực thể nhạy cảm/công khai trên URL giúp chống đoán số thứ tự ID (ID Enumeration Attack, ví dụ không thể đoán `/api/v1/cvs/1`, `/api/v1/cvs/2`).
   - `skills` là bảng danh mục nhỏ (vài trăm đến vài nghìn kỹ năng), dùng `INT` tiết kiệm dung lượng cho bảng nối `job_skills` & `cv_skills` và join nhanh hơn.
2. **Tại sao tách bảng `skills` chuẩn hóa (`normalized_name`) thay vì lưu mảng chuỗi trực tiếp trong `jobs`?**
   - Để tránh lệch chữ hoa/thường (`"ReactJS"`, `"React"`, `"react.js"`), giúp truy vấn lọc theo kỹ năng có index cực nhanh, và làm đầu vào sạch cho thuật toán **Data Mining / Association Rules** (ví dụ: tìm các kỹ năng thường đi cặp với nhau).
3. **Làm sao chống trùng lặp khi Crawler chạy nhiều lần?**
   - Đặt ràng buộc duy nhất `UNIQUE(source_name, external_id)` trên bảng `jobs` (khi `external_id IS NOT NULL`). Khi cào lại tin cũ, hệ thống dùng `UPSERT` (cập nhật thay vì tạo bản ghi mới).
4. **Tại sao có trường `model_version` và `explanation (JSONB)` trong `match_results`?**
   - Khi bạn train phiên bản model mới trên Google Colab (`v1.0 → v2.0`), hệ thống biết kết quả nào tính bằng model cũ để tính lại.
   - `explanation` lưu chi tiết kỹ năng khớp, kỹ năng thiếu, điểm từng tiêu chí giúp AI minh bạch (Explainable AI) thay vì một con số "hộp đen".
5. **Chỉ mục (Indexes) tối ưu hiệu năng**:
   - `jobs(status, published_at DESC)` — tăng tốc trang danh sách việc làm mới nhất.
   - `jobs(source_name, external_id)` — unique index cho crawler upsert.
   - `GIN Index` trên cột tìm kiếm toàn văn (`tsvector` của `title + description`) — tìm kiếm từ khóa tiếng Anh/Việt cực nhanh ngay trong PostgreSQL.
   - `match_results(cv_id, match_score DESC)` — lấy Top việc làm phù hợp nhất trong tích tắc.
   - `applications(user_id, job_id)` — unique constraint đảm bảo 1 ứng viên không bấm nộp trùng 2 lần vào cùng 1 job.

---

## 3. Hướng Dẫn Nhanh Dùng PostgreSQL Cho Người Mới

Bạn **không cần cài đặt PostgreSQL thủ công lên Windows** (tránh rác máy và xung đột port). Toàn bộ chạy trong Docker:

1. **Cách kết nối & xem bảng trực quan**:
   - Cài phần mềm miễn phí **DBeaver Community** (rất phổ biến ở doanh nghiệp, dùng giống SSMS).
   - Chọn **New Database Connection → PostgreSQL**, điền:
     - Host: `localhost`
     - Port: `5432`
     - Database: `job_matching`
     - Username / Password: lấy trong file `.env`
2. **Quy tắc Migration với Prisma (chuẩn doanh nghiệp)**:
   - Khi đang phát triển (dev), sửa `backend/prisma/schema.prisma` rồi chạy:
     ```powershell
     npx prisma migrate dev --name add_jobs_table
     ```
     Prisma sẽ tự sinh file SQL có lịch sử trong `backend/prisma/migrations/` — **phải commit thư mục này lên Git**.
   - Trên CI / Production, chỉ chạy:
     ```powershell
     npx prisma migrate deploy
     ```
   - **Tuyệt đối không dùng `prisma db push`** cho production vì dễ gây mất dữ liệu ngoài ý muốn.

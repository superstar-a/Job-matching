# 📚 Tài Liệu Kỹ Thuật — Job-Matching v2 (Local-First & Enterprise Standard)

Thư mục `docs/` là **nguồn chân lý duy nhất (Single Source of Truth)** cho toàn bộ dự án **Job-Matching v2**.
Mọi thay đổi về mã nguồn, cơ sở dữ liệu, API, AI model và CI/CD đều phải tuân thủ quy định tại đây.

---

## 🧭 Bản Đồ Tài Liệu

| STT | Tài liệu | Mục đích & Khi nào cần đọc |
|---|---|---|
| 01 | [01-ARCHITECTURE.md](./01-ARCHITECTURE.md) | Kiến trúc tổng thể, luồng dữ liệu, lý do chọn công nghệ, giải thích cây thư mục toàn dự án |
| 02 | [02-DATABASE-ERD.md](./02-DATABASE-ERD.md) | Thiết kế CSDL **PostgreSQL**, sơ đồ ERD, giải thích từng bảng/index và hướng dẫn dùng PostgreSQL local |
| 03 | [03-API-AND-AI-SPEC.md](./03-API-AND-AI-SPEC.md) | Chuẩn REST API (`/api/v1`), xử lý bất đồng bộ, thiết kế Crawler và quy trình MLOps train trên Google Colab |
| 04 | [04-WORKFLOW-AND-CICD.md](./04-WORKFLOW-AND-CICD.md) | Quy trình Git, chuẩn Commit, chiến lược Test (Unit/Integration/E2E) và CI/CD Pipeline chuẩn doanh nghiệp |
| 05 | [05-ROADMAP-AND-FILE-MAP.md](./05-ROADMAP-AND-FILE-MAP.md) | Lộ trình xây dựng 6 giai đoạn, bản đồ giải thích từng file & bộ câu hỏi phản biện đồ án |

---

## 📜 4 Nguyên Tắc Bất Di Bất Dịch Của Dự Án

1. **100% Local-First, Không phụ thuộc AWS**: Toàn bộ hạ tầng (PostgreSQL, Redis, MinIO, Backend, AI Service, Frontend) chạy qua `docker compose up` trên máy cá nhân, nhưng vẫn giữ đúng kiến trúc có thể triển khai lên Cloud về sau.
2. **Hiểu 100% trước khi bước tiếp**: Không sinh code tràn lan. Mỗi giai đoạn chỉ tạo file thuộc phạm vi giai đoạn đó, cập nhật vào [05-ROADMAP-AND-FILE-MAP.md](./05-ROADMAP-AND-FILE-MAP.md) kèm giải thích rõ ràng.
3. **Tuân thủ Git Workflow & Docs**: Không push trực tiếp lên `main`. Mọi thay đổi thực hiện trên nhánh `feat/*`, `fix/*`, `chore/*`, `docs/*` và merge qua Pull Request.
4. **CI/CD Xanh 100%**: Mọi Pull Request bắt buộc pass toàn bộ Quality Gate (Lint, Typecheck, Unit Test, Integration Test, Security Scan, Docker Build) trước khi merge.

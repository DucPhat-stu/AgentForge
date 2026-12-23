# Nhật ký thay đổi

## 2026-12-23 · S1.1 · Khung dự án

- Tạo cấu trúc `src/agentforge/` từ đầu tại MultiAgent theo `docs/core-docs.md` §3, kèm `storage/migrations/` theo ERD §6.
- Thêm cấu hình mẫu cho bảy bước, năm agent, ba mức effort, các profile, ba lĩnh vực luật và quy tắc G/L. Chưa chọn model hoặc bật kết nối nguồn ngoài.
- Thêm `agentforge init-vault` để khởi tạo cây dữ liệu theo §8.1 và §10, giữ nguyên ghi chú sẵn có.
- Loại dữ liệu trong `/vault/`, cache Python và trạng thái giao diện Obsidian khỏi Git.
- Thêm [mục lục Obsidian](docs/MultiAgent/INDEX.md) và [báo cáo kiểm tra](docs/reviews/s1-1.md). Giữ nguyên checklist trong `docs/plan.md` theo yêu cầu.

S1.1 chỉ bao gồm cây dự án. Các thử nghiệm S0 và chức năng S1.2–S1.5 chưa được nghiệm thu.

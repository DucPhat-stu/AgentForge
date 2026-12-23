---
id: mod-storage
title: "Lưu trữ và ngữ cảnh"
tags: [codebase, storage, v1]
l0: "SQLite giữ trạng thái. Markdown và JSON giữ nội dung trong vault/ ở gốc dự án."
l1: "Lệnh init-vault đã khởi tạo bố cục dữ liệu và giữ tệp có sẵn. S1.3 sẽ bổ sung Storage và SQLite. S6 phụ trách chỉ mục FTS5, băm nội dung và chọn ngữ cảnh theo ngân sách token."
links: [mod-pipeline-engine, mod-connectors, mod-scheduler, project-tree, sprint-status]
hash: "061ba7e1cd4304755bf6bcbdc07ed0562ff3070cfe77eb99d6fed7f0ef2aceb5"
updated: 2026-12-23
---
# Lưu trữ và ngữ cảnh

Xem [[project-tree|vị trí hai vault]] và `docs/core-docs.md` §7–8. S1.1 đã có `src/agentforge/vault/store.py`. Các thành phần còn lại ở mức thiết kế.

| Đường dẫn trong vault dữ liệu | Mục đích |
| --- | --- |
| `runs/<id>/` | Artifact của [[Welcome\|từng lần chạy]] |
| `sources/` | Văn bản và metadata từ [[mod-connectors\|connector]] |
| `notes/`, `INDEX.md` | Ghi chú liên kết và mục lục L0 |
| `profile/`, `project/` | Chủ đề, văn phong, [[mod-scheduler\|lịch]] và mục tiêu |
| `.index/agentforge.db` | Trạng thái SQLite và chỉ mục FTS5 dự kiến |

Ghi artifact qua tệp tạm và `os.replace`. Tách SQL khỏi agent và API. Migration đặt ở `src/agentforge/storage/migrations/`. Xem [[sprint-status]] trước khi dùng phần `[EXT]` trong `docs/system-design/erd.md`.

Ở S6, chọn ứng viên bằng BM25 và liên kết sâu một cấp. Lấy L0 cho tất cả ứng viên, L1 cho nhóm phù hợp nhất và L2 khi cần toàn văn. Ngân sách dự kiến 4k token cho fast và 8k cho smart. Giữ tóm tắt cũ khi hash không đổi và ghi ID đã dùng vào `context.md`.

# Migration SQLite

S1.3 sẽ đặt migration tại đây. Xem `docs/core-docs.md` §7 và
`docs/system-design/erd.md` §4–6 trước khi thêm SQL.

- Tách bảng và cột `[BASE]` khỏi đề xuất `[EXT]` còn chờ duyệt.
- Sao lưu trước khi nâng cấp, theo dõi phiên bản và checksum từng migration.
- Kiểm thử chạy lại trên SQLite tạm và kiểm tra khóa ngoại.

S1.1 chưa tạo cơ sở dữ liệu.

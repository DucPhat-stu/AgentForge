# AGENTS.md — Quy tắc cô lập nhánh & chống xung đột merge

> File này áp dụng cho **cả hai nhánh `main` (Backend) và `frontend(design)` (Frontend)**.
> Giữ nội dung **giống hệt nhau trên cả hai nhánh** để khi merge không phát sinh conflict.

## 1. Quy tắc bắt buộc khi thực hiện sprint

**Trong khi thực hiện task sprint trên nhánh của mình, KHÔNG ĐƯỢC sửa các tệp thuộc phạm vi nhánh/sprint kia đang thực hiện**, nhằm tránh conflict khi merge giữa `main` (backend) và `frontend(design)` (frontend).

| Nhánh | Phạm vi **ĐƯỢC** sửa | Phạm vi **CẤM** sửa |
|---|---|---|
| **`main`** (Backend) | `src/`, `config/`, `tests/`, `pyproject.toml`, `Dockerfile`, `scripts/`, `postman/`, `sonar-project.properties`, `docs/plan.md`, `docs/core-docs.md`, `docs/brief.md`, `docs/system-design/`, `docs/decisions/`, `docs/spikes/`, `docs/reviews/`, `docs/MultiAgent/`, `CHANGELOG.md`, `README.md` | `frontend/`, `docs/design.md`, `docs/planFE.md` |
| **`frontend(design)`** (Frontend) | `frontend/`, `docs/design.md`, `docs/planFE.md` | `src/`, `config/`, `tests/`, `pyproject.toml`, `Dockerfile`, `scripts/`, `postman/`, `sonar-project.properties`, `docs/plan.md`, `docs/core-docs.md`, `docs/brief.md`, `docs/system-design/`, `docs/decisions/`, `docs/spikes/`, `docs/reviews/`, `docs/MultiAgent/`, `CHANGELOG.md`, `README.md` |

## 2. Xử lý phụ thuộc & file dùng chung

1. **Không sửa chéo "cho tiện":** Không format lại, không sửa nhỏ, không tick checklist, không thêm ghi chú vào file thuộc nhánh kia — kể cả khi phát hiện lỗi nhỏ.
2. **Thay đổi contract API / schema / `[EXT]`:**
   - Trên `frontend(design)`: **không** tự sửa `src/` hay `docs/core-docs.md`. Ghi yêu cầu vào mục phụ thuộc trong `docs/planFE.md §3` và dùng `mockAdapter.ts` cho tới khi `main` triển khai xong.
   - Trên `main`: giữ tương thích với contract đã công bố trong `docs/core-docs.md §12`; nếu bắt buộc đổi contract đang dùng cho FE, ghi rõ vào `CHANGELOG.md` để nhánh FE đồng bộ sau khi merge/rebase.
3. **Nhật ký thay đổi:** Backend ghi vào `CHANGELOG.md` và `docs/plan.md`. Frontend ghi vào `docs/planFE.md` (không sửa `CHANGELOG.md` trên nhánh `frontend(design)` để tránh conflict khi merge).
4. **File `AGENTS.md`:** Chỉ cập nhật khi chủ dự án yêu cầu và đồng bộ giống hệt từng byte trên cả hai nhánh.

## 3. Checklist bắt buộc trước khi bắt đầu và trước khi commit

- Kiểm tra đúng nhánh hiện tại: `git branch --show-current`.
- Trước khi commit, chạy `git status` và `git diff --name-only` — xác nhận **100% file thay đổi** nằm trong cột **ĐƯỢC sửa** của nhánh đang đứng.
- Nếu cần chạm file ngoài phạm vi → **dừng lại và báo người dùng**, không tự ý sửa.

## 4. Ràng buộc sản phẩm luôn giữ nguyên

- Không tắt kiểm duyệt nguồn/trích dẫn (`Verifier`) ở backend hay hiển thị `FABRICATED` trong `final.md` ở frontend.
- Không hard-code hoặc ghi log `AGENTFORGE_TOKEN`, API key cloud, hoặc nội dung prompt thô.
- Luôn giữ tuyên bố miễn trừ *"Hỗ trợ nghiên cứu, không phải tư vấn pháp lý."* (NP-4, L-07).

---
id: mod-model-router
title: "Chọn model và ngân sách"
tags: [codebase, models, v1]
l0: "Router dùng bảng effort để chọn tier từng bước. Danh sách model chờ Sprint 0."
l1: "Cấu hình nằm trong config/effort.yaml và config/models.yaml. Agent chỉ biết fast hoặc smart. Profile free-local chỉ dùng Ollama, dữ liệu ở lại máy. Cần kết quả đo trước khi điền danh sách model."
links: [mod-pipeline-engine, mod-verifier, sprint-status]
hash: "fa7e4ba18534d5d4ff552d11d9db8dec5bc3247252a642feb2f451ad9d43b793"
updated: 2026-12-23
---
# Chọn model và ngân sách

[[Welcome|Pipeline Engine]] gọi `src/agentforge/pipeline/router.py` ở bước 4. Router đọc bảng cấu hình bằng code. S2.4 sẽ ghi kết quả theo bước vào `run.yaml`.

| Effort | Brief và scope | Plan | Thực thi | Kiểm tầng 3 |
| --- | --- | --- | --- | --- |
| low | fast | bỏ | fast | bỏ |
| medium | fast | fast | smart | lấy mẫu 30% |
| high | smart | smart, chờ duyệt | smart | 100% |

[[mod-verifier|Kiểm tầng 1 và 2]] luôn bắt buộc. Tác vụ thay đổi dữ liệu cần duyệt kế hoạch. Trước mỗi lượt gọi phải kiểm tra ngân sách. Không tự chuyển sang cloud khi chạy `free-local`.

Cần đo RAM đỉnh, token/giây và chất lượng tiếng Việt trên 10 câu mẫu ở S0.4. Xem [[sprint-status]] trước khi chốt cấu hình theo `docs/core-docs.md` §4 và §9.

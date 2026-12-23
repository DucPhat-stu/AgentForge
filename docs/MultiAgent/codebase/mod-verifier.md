---
id: mod-verifier
title: "Kiểm chứng nhận định"
tags: [codebase, verification, v1]
l0: "Bước 7 bắt buộc kiểm nguồn, vị trí và trích dẫn trước khi xuất final.md."
l1: "Kiểm tầng 1–2 bằng code cho mọi mức effort. Tầng 3 dùng model để đánh giá mức hỗ trợ của nguồn. Tầng 4 đối chiếu các quy tắc theo thứ tự toàn cục, lĩnh vực và người dùng. Loại FABRICATED khỏi kết quả giao."
links: [mod-pipeline-engine, mod-model-router, mod-connectors, sprint-status]
hash: "d180c2650ef96837fb2a64d06f533449a79cbc625565f270f491c59edb7666c1"
updated: 2026-12-23
---
# Kiểm chứng nhận định

S4 triển khai `src/agentforge/verify/`. S5 nối vào [[Welcome|Engine]] qua `pipeline/verify_step.py`. Đối chiếu `docs/core-docs.md` §5–6 và §15.

1. Xác nhận nguồn và vị trí trong [[mod-connectors|văn bản đã tải]].
2. Với `QUOTE`, chuẩn hóa Unicode NFC, chữ hoa thường, khoảng trắng, dấu nháy và gạch ngang. Giữ dấu tiếng Việt. Ưu tiên khớp nguyên văn. Ngưỡng gần đúng dự kiến là 95, cần đo lại.
3. Kiểm mức ủng hộ với tỷ lệ theo [[mod-model-router|effort]]. Đánh giá của model chỉ có giá trị hỗ trợ.
4. Đối chiếu quy tắc G, L, U trong `scope.md` rồi ghi `verification.md`.

Nhãn hiển thị gồm `VERIFIED_QUOTE`, `VERIFIED_SOURCE`, `UNVERIFIED`, `UNSUPPORTED`. Hai nhãn cuối đi cùng cảnh báo. Ghi log và loại `FABRICATED` trước khi giao. Xem [[sprint-status]] về các trường hợp tài liệu mô tả khác nhau.

Mục tiêu v1 trên ít nhất 50 ca, gồm ít nhất 15 ca đối kháng, là không lọt nguồn bịa, 100% nhận định có nhãn và ít nhất 95% trích dẫn hiển thị khớp nguồn. Đây là tiêu chí cần đo.

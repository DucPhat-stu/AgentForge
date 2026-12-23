---
id: mod-connectors
title: "Nguồn và bộ nhớ đệm"
tags: [codebase, sources, v1]
l0: "Mọi nguồn qua Connector. Chỉ khai báo local_files trong ba domain ban đầu."
l1: "Mỗi connector cần tìm kiếm, tải nguồn và kiểm tra vị trí trích dẫn. Nguồn ngoài phải có kết quả thử nghiệm trước khi viết mã. Dữ liệu đã tải nằm trong vault/sources để kiểm tra lại."
links: [mod-storage, mod-verifier, sprint-status]
hash: "0d6b2e25df3dd0f12e991a61b0d181914994465b3f97328d661a90261585b06f"
updated: 2026-12-23
---
# Nguồn và bộ nhớ đệm

Điểm vào dự kiến là `src/agentforge/connectors/base.py`, theo `docs/core-docs.md` §11. Chưa có triển khai tải nguồn.

| Nguồn | Điều cần xác minh |
| --- | --- |
| `local_files` | S3.2 đọc PDF, DOCX, Markdown và lập bản đồ vị trí. Đây là phương án dự phòng cho luật VN |
| `eurlex` | S0.1 tra CELEX, lấy toàn văn và kiểm vị trí điều khoản, ngôn ngữ, giới hạn truy cập |
| `scholar` | S0.2 tìm bài, lấy DOI, tóm tắt, kiểm giới hạn và yêu cầu khóa |
| `vbpl` | S0.3 đọc điều khoản sử dụng, kiểm quyền truy cập, điều khoản và hiệu lực. S3.5 chỉ làm khi có GO |

[[mod-storage|Kho nguồn]] lưu nội dung theo hash. [[mod-verifier|Verifier]] cần văn bản và bản đồ vị trí từ đúng phiên bản đã truy xuất. Xem [[sprint-status]] và `docs/spikes/` trước khi triển khai.

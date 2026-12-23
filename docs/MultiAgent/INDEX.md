---
id: index
title: "AgentForge Research"
tags: [agentforge, project]
l0: "Điểm bắt đầu cho người phát triển. Mở bản đồ mã, trạng thái sprint và các quyết định còn chờ."
l1: "AgentForge hỗ trợ nghiên cứu tại máy người dùng, ưu tiên model miễn phí. Trọng tâm dự kiến của v1 là nghiên cứu luật Việt Nam và EU. Khung S1.1 đã có lệnh khởi tạo dữ liệu. Cần kiểm chứng nguồn và model trước khi dùng thật."
links: [project-tree, sprint-status, mod-pipeline-engine, mod-model-router, mod-connectors, mod-verifier, mod-storage, mod-scheduler]
hash: "0990363a84cbea6ba15f0c027ffdd4e465bc2e1de90056feb3c2e6aac9956b9a"
updated: 2026-12-23
---
# AgentForge Research

**Bắt đầu** · [[sprint-status|Tiến độ và việc còn mở]] · [[project-tree|Bản đồ mã nguồn]]

Đích của v1 là giúp nghiên cứu sinh tìm nguồn, tóm tắt, lập dàn ý, triển khai ý tưởng và nhận bản tin. Từng nhận định cần có nhãn kiểm chứng. Mọi đầu ra luật phải có câu “Hỗ trợ nghiên cứu, không phải tư vấn pháp lý.”

## Lần theo một yêu cầu

| Bước | Thành phần | Tệp của lần chạy |
| --- | --- | --- |
| 1–3 | [[Welcome\|Pipeline Engine]] điều phối brief, phạm vi và kế hoạch | `brief.md`, `scope.md`, `plan.md` |
| 4 | [[mod-model-router\|Chọn mức xử lý]] | `run.yaml` |
| 5 | [[mod-storage\|Chọn ngữ cảnh]] | `context.md` |
| 6 | [[mod-connectors\|Thu thập nguồn]] và viết bản nháp | `sources.json`, `draft.md` |
| 7 | [[mod-verifier\|Xác minh trước khi giao]] | `verification.md`, `final.md` |

[[mod-scheduler|Lịch tự động]] đưa bản tin vào cùng hàng đợi. Máy mục tiêu có 8 GB RAM, chỉ nạp một model local tại một thời điểm. Mục tiêu tổng RAM của ứng dụng và model là tối đa 6 GB.

## Đọc trước khi sửa

Các đường dẫn dưới đây tính từ thư mục `MultiAgent/` của dự án.

1. `docs/brief.md` cho mục tiêu và giới hạn sản phẩm.
2. `docs/plan.md` cho nhiệm vụ và tiêu chí nghiệm thu của sprint.
3. `docs/core-docs.md` cho hợp đồng kỹ thuật. Đọc INDEX rồi chọn đúng mục.
4. `docs/system-design/` cho ERD, luồng, cách kiểm thử và rà soát. Các mục `[EXT]` là đề xuất.

## Ghi chú mô-đun

```dataview
TABLE WITHOUT ID file.link AS "Ghi chú", l0 AS "Tóm tắt"
FROM #codebase
SORT file.name ASC
```

---
id: sprint-status
title: "Tiến độ và việc còn mở"
tags: [agentforge, sprint]
l0: "Đã dựng khung S1.1 trên thư mục mới. Sprint 0 và S1.2–S1.5 còn mở."
l1: "Ngày 23/12/2026, dự án chỉ có tài liệu và cấu hình công cụ trước khi dựng khung. Chủ dự án chọn tạo mới tại MultiAgent và giữ nguyên tài liệu cũ. Tệp plan.md vẫn giữ trạng thái ban đầu. Chưa có kết quả thử nghiệm dịch vụ, model hay cơ sở dữ liệu."
links: [index, project-tree, mod-model-router, mod-connectors, mod-verifier, mod-storage]
hash: "3b1738011815b515d38ee8367646eae4759f67ecbee2e9110fd87af03b724abc"
updated: 2026-12-23
---
# Tiến độ và việc còn mở

[[INDEX|Tổng quan]] · [[project-tree|Cây dự án]]

## Bàn giao 23/12/2026

- [x] S1.1 Dựng khung Python, cấu hình, thư mục kiểm thử, cây dữ liệu và bản đồ Obsidian.
- [ ] S0.1–S0.3 Thử nghiệm từng [[mod-connectors|nguồn dữ liệu]], ghi kết quả tại `docs/spikes/`.
- [ ] S0.4–S0.5 Đo model và chốt cấu hình [[mod-model-router|fast/smart]], ngưỡng trích dẫn và connector.
- [ ] S1.2–S1.5 Định nghĩa artifact, [[mod-storage|Storage]], workspace từng run và API/CLI tạo run.

Mốc S1.1 được làm riêng để chuẩn bị cấu trúc. Chưa có mã AgentForge cũ để chuyển sang `core/`. Tệp `docs/plan.md` giữ nguyên theo yêu cầu. Đối chiếu thêm `CHANGELOG.md` và `docs/reviews/s1-1.md` khi tiếp tục.

## Cần chốt trước khi triển khai phần liên quan

- A1 vẫn là giả định v1 tập trung luật VN–EU. Tên chính thức, giấy phép, máy chuẩn, chủ đề mẫu và thời điểm làm giao diện còn mở theo §7 của kế hoạch.
- §4.4 và §9 của core-docs khác nhau về `free-local`. Cấu hình liệt kê profile theo §9, chưa chốt schema cho `run.yaml`.
- Với effort thấp, cần thống nhất việc ghi tệp kế hoạch tự động khi bỏ bước 3–4. Với [[mod-verifier|Verifier]], cần thống nhất nhãn khi sai locator hoặc trích đoạn.
- Xác nhận các đề xuất `[EXT]` trong ERD trước khi triển khai schema. Chưa duyệt hợp đồng cổng gửi dữ liệu lên cloud.

## Các mốc sau

S2 lập kế hoạch và định tuyến, S3 lấy nguồn, S4 kiểm duyệt, S5 nối pipeline, S6 vault, S7 lịch tự động, S8 golden set và S9 nghiệm thu v1. Nhánh IT và giao diện dự kiến ở v2. Chỉ chuẩn bị phát hành công khai ở v3.

Chia mỗi đợt thành tối đa 5 việc và 8 tệp. Ưu tiên kiểm thử offline. Khi có server, chạy kiểm thử API cục bộ và đối chiếu `docs/system-design/workflow.md` §4.

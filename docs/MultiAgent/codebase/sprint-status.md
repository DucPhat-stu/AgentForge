---
id: sprint-status
title: "Tiến độ và việc còn mở"
tags: [agentforge, sprint]
l0: "Đã nghiệm thu Sprint 0–2. Sprint 3 bắt đầu với tệp cục bộ, cache và Cellar."
l1: "S0 có bốn spike và ADR-09. S1 cung cấp SQLite, vault, API và CLI. S2 chạy bước 1–4 bằng MockProvider, low bỏ gọi planner và high chờ duyệt. Chưa gọi model hoặc connector thật từ pipeline."
links: [index, project-tree, mod-model-router, mod-connectors, mod-verifier, mod-storage]
hash: "ec87a1583da5cdcc9fb45a41e64a3daed3a7a064eb8e247a017f581705d8c471"
updated: 2026-12-29
---
# Tiến độ và việc còn mở

[[INDEX|Tổng quan]] · [[project-tree|Cây dự án]] · [Kế hoạch gốc](../../plan.md)

## Bàn giao 29/12/2026

- [x] S0.1–S0.5 Đã chốt [ADR-09](../../decisions/ADR-09-sprint-0.md) từ bốn spike. Cellar dùng có điều kiện. Tạm hoãn Semantic Scholar không khóa và truy cập tự động vbpl.vn. Qwen3 1.7B là lựa chọn thử nghiệm cho cả hai tier khi tích hợp.
- [x] S1.1–S1.5 Có khung Python, artifact Pydantic, [[mod-storage|SQLite và vault]], API và CLI tạo, đọc run.
- [x] S2.1–S2.5 MockProvider lập brief, hợp nhất G/L/U vào scope và ghi kế hoạch cùng định tuyến theo effort. Đã kiểm tra ba mức effort, duyệt và từ chối trên server cục bộ.

## Chạy lại Sprint 2

Đặt biến môi trường `AGENTFORGE_TOKEN` trong phiên chạy. Từ thư mục dự án, đặt `AGENTFORGE_PROVIDER=mock` và chạy `uvicorn agentforge.api.app:app --host 127.0.0.1`. Mặc định đọc `config/`, có thể chỉ định thư mục khác qua `AGENTFORGE_CONFIG`. Nếu không chọn provider, API vẫn tạo run rỗng như S1. CLI tạo run rỗng độc lập với chế độ API.

1. Gửi `POST /runs` kèm Bearer token và body `{"prompt":"Lập dàn ý về dữ liệu cá nhân","domain":"law_vn","effort":"high"}`.
2. Xem `brief.md`, `scope.md`, `plan.md` và `run.yaml` ở `vault/runs/<id>/`. Với `low`, code tạo kế hoạch mặc định, bước planner có trạng thái `skipped`. Với `medium`, planner chạy và không cần duyệt tác vụ chỉ đọc.
3. Với `high`, kiểm tra `waiting_approval` qua `GET /runs/{id}`. Đối chiếu `payload_hash` với SHA-256 của `plan.md` đã xem. Dùng [contract §12](../../core-docs.md#12-api-cục-bộ-fastapi-127001) để duyệt hoặc từ chối. Run sẵn sàng cho bước 5 có trạng thái `queued` cùng bốn bản ghi bước. Từ chối chuyển sang `cancelled`.

## Sprint 3 tiếp theo

- [ ] S3.1–S3.2 Làm giao diện [[mod-connectors|Connector]], cache, `local_files` và bản đồ locator. Tệp người dùng có quyền cung cấp là đường chính cho Việt Nam.
- [ ] S3.3 Dùng [kết quả Cellar](../../spikes/eurlex.md) để thử tải, lưu cache và kiểm tra locator đúng lẫn sai. Kiểm tra riêng phiên bản và hiệu lực.
- [ ] S3.4–S3.5 Đối chiếu [giới hạn 429](../../spikes/scholar.md) và [điều kiện của vbpl.vn](../../spikes/vbpl.md). Ghi lý do hoãn các nguồn NO-GO. Không tự bật nguồn ngoài.

## Giới hạn và quyết định còn mở

- S2 chỉ lập kế hoạch ngoại tuyến. Chưa tích hợp model thật, cấp quyền gửi dữ liệu ra cloud hoặc triển khai các đề xuất `[EXT]`. Giữ profile `free` cho run. `free-local` chưa có trong schema `run.yaml`.
- S4 cần thử sai số, phủ định và ngữ cảnh bị cắt với [[mod-verifier|Verifier]]. Ngưỡng 95 có thể bỏ lọt các trường hợp này. S5 mới nối quy trình tạo và kiểm tra đầu ra.
- Các câu hỏi về phạm vi v1, tên, giấy phép, máy chuẩn, chủ đề mẫu và giao diện vẫn theo §7 trong kế hoạch. Mỗi đợt tối đa 5 task và 8 tệp, gồm tài liệu và kiểm thử.

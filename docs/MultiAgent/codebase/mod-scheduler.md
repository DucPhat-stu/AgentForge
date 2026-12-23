---
id: mod-scheduler
title: "Bản tin và lịch chạy bù"
tags: [codebase, scheduler, v1]
l0: "S7 dự kiến chạy bản tin theo giờ, chạy bù một lần và loại nguồn đã gửi."
l1: "Lịch nằm tại vault/profile/schedules theo từng chủ đề. Mỗi lịch có ngân sách riêng và dùng pipeline low. Lịch và yêu cầu trực tiếp phải đi qua cùng hàng đợi để chỉ nạp một model local."
links: [mod-pipeline-engine, mod-storage, mod-verifier]
hash: "fa1f3f98ac619e423b32978e8e130ef267573dfb091a1d735f8ec1dd9f8ab320"
updated: 2026-12-23
---
# Bản tin và lịch chạy bù

Vị trí triển khai là `src/agentforge/scheduler/store.py` và `runner.py`, theo `docs/core-docs.md` §10. Chưa có tác vụ chạy nền.

- Đọc lịch đang bật từ `vault/profile/schedules/<id>.yaml` khi khởi động.
- Nếu bỏ lỡ giờ chạy nhưng còn trong `max_age_hours`, xếp đúng một lượt và thông báo “đã chạy bù”.
- Dùng [[mod-storage|lịch sử gửi]] để tránh gửi lại cùng nguồn. Kiểm ngân sách của lịch trước khi chạy.
- Chạy `daily_digest` qua [[Welcome|Engine]] với effort thấp và vẫn [[mod-verifier|kiểm nguồn ở tầng 1–2]].

Nghiệm thu bằng đồng hồ giả lập. Lịch đặt 7 giờ, máy bật lại lúc 9 giờ trong hạn cho phép thì nhận đúng một bản tin. Khởi động lại lần nữa không gửi trùng.

---
id: mod-pipeline-engine
title: Pipeline Engine
tags: [codebase, pipeline, v1]
l0: "Điều phối 7 bước tuần tự, checkpoint từng bước, vòng revise tối đa 2 lần."
l1: "Đọc cấu hình từ run.yaml và effort.yaml. Mỗi bước ghi artifact nguyên tử (.tmp -> os.replace) và phát sự kiện vào bảng run_events để SSE stream."
links: [mod-model-router, mod-verifier, mod-storage]
hash: ""
updated: 2026-12-23
---

## File chính
- `src/agentforge/pipeline/engine.py`

## Quan hệ
- Gọi [[mod-model-router]] để chọn model theo tier.
- Gọi [[mod-verifier]] trước khi xuất `final.md`.

## Ghi chú / Bẫy kỹ thuật
- Phải đi qua Single-Run Queue để không nạp 2 model Ollama cùng lúc.
---
id: project-tree
title: "Bản đồ mã nguồn"
tags: [agentforge, architecture]
l0: "Mã nằm tại src/agentforge, cấu hình ở config, dữ liệu cục bộ ở vault."
l1: "Thư mục MultiAgent hiện tại là gốc dự án. Obsidian lưu trí nhớ phát triển trong docs/MultiAgent. Lệnh init-vault chỉ khởi tạo cây dữ liệu nghiên cứu riêng. Tên tệp trong khung cho biết nơi triển khai theo kế hoạch."
links: [index, mod-pipeline-engine, mod-storage, mod-model-router, mod-verifier, mod-connectors, mod-scheduler, sprint-status]
hash: "f03fdc12e83946878bf7c0bb54e242b012d90c785e5dfce7b9ef47f82e371429"
updated: 2026-12-23
---
# Bản đồ mã nguồn

[[INDEX|Tổng quan]] · [[sprint-status|Tiến độ]]

| Đường dẫn                                   | Vai trò                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| `pyproject.toml` và `src/agentforge/cli.py` | Đóng gói Python ≥ 3.10 và lệnh `agentforge init-vault`                   |
| `config/`                                   | Cấu hình agent, model, effort, ba domain và quy tắc G/L                  |
| `src/agentforge/core/`                      | Provider, mức sử dụng, ngân sách và cấu hình cho [[mod-model-router]]    |
| `src/agentforge/pipeline/` và `agents/`     | [[Welcome\|Engine]] điều phối các bước. Năm agent đảm nhận phần nội dung |
| `src/agentforge/connectors/`                | [[mod-connectors\|Nguồn cục bộ và nguồn cần thử nghiệm]]                 |
| `src/agentforge/verify/`                    | [[mod-verifier\|Kiểm nguồn và nhận định]]                                |
| `src/agentforge/storage/` và `vault/`       | [[mod-storage\|SQLite, Markdown và context pack]]                        |
| `src/agentforge/scheduler/`                 | [[mod-scheduler\|Bản tin và lịch chạy bù]]                               |
| `src/agentforge/api/`                       | Vị trí cho ứng dụng FastAPI cùng `routes/` từ S1.5                       |
| `tests/`                                    | Unit, integration và golden set                                          |
| `docs/`                                     | Tài liệu gốc, `system-design/`, `spikes/`, `decisions/`, `reviews/`      |

## Hai nơi lưu dữ liệu

- `docs/MultiAgent/` là vault Obsidian này, dành cho kiến thức về dự án.
- `vault/` tại gốc chứa dữ liệu của người nghiên cứu. Đường dẫn `/vault/` trong `.gitignore` chỉ loại trừ thư mục này, vẫn giữ mã ở `src/agentforge/vault/`.

Từ gốc dự án, chạy `python -m pytest -q` để kiểm tra. Xem `README.md` tại gốc để cài đặt hoặc chạy CLI trực tiếp.

# System Design Core — AgentForge Research

> **Tài liệu lõi kiến trúc dài hạn** được phân tích từ [brief.md](../brief.md), [core-docs.md](../core-docs.md), và [plan.md](../plan.md) (phiên bản gốc `0.1`, ngày `2026-12-23`).
> Mục đích: làm **Single Source of Truth về thiết kế hệ thống** để AI coder thực thi đúng từng sprint, và làm **khung kiểm định độ tin cậy & tối ưu hóa server** sau mỗi lần hoàn thành code.

> [!IMPORTANT]
> Theo quy ước `core-docs.md` §16.2 và §16.10, tài liệu này **không âm thầm sửa đổi** contract gốc trong `core-docs.md`. Mọi bảng/cột/cổng đề xuất mở rộng cho độ tin cậy đều được đánh dấu `[EXT]` để nhóm chốt và đồng bộ vào `core-docs.md` (§7, §9, §12, §18) khi triển khai Sprint tương ứng.

---

## 1. Chỉ mục đọc nhanh (tiết kiệm token cho AI)

| Tài liệu | Nội dung chính | Khi nào cần đọc |
|---|---|---|
| [README.md](./README.md) | Kiến trúc tổng thể, NFRs, mô hình đồng thời 8GB RAM, khoảng trống phát hiện từ docs v0.1 | Trước khi thiết kế sprint mới hoặc review kiến trúc |
| [erd.md](./erd.md) | ERD đầy đủ (Mermaid), data dictionary `[BASE]` + `[EXT]`, indexes, FTS5, SQLite PRAGMAs, mapping file system | Sprint 1, 3, 4, 6, 7, 8 hoặc khi đổi schema |
| [activity-diagrams.md](./activity-diagrams.md) | State machine vòng đời run, Activity Diagram pipeline 7 bước, Verifier, Vault/Context Pack, Scheduler/Catch-up, Recovery | Sprint 2, 4, 5, 6, 7 hoặc khi debug luồng/retry |
| [workflow.md](./workflow.md) | Workflow chính cho AI thực thi, sequence runtime API/SSE, ma trận truy vết rule (NP/G/L), checklist kiểm tra system & server | Mỗi lần code xong một sprint/task và khi audit server |

---

## 2. Kiến trúc tổng thể (System Context & Containers)

```mermaid
flowchart TB
    User["Nguoi dung / Nghien cuu sinh"]
    CLI["CLI (agentforge)"]
    UI["UI App (hoan v2 - Tauri/Web local)"]

    subgraph Host["May local (8GB RAM, <= 6GB tong, CPU-first)"]
        direction TB
        API["Local API (FastAPI 127.0.0.1 + Local Token Auth)"]
        Sched["Scheduler (APScheduler + Catch-up)"]
        Lock["Single-Run Execution Queue (RAM Guard)"]
        Engine["Pipeline Engine (7 buoc, checkpoint/resume)"]

        subgraph Core["Core Modules"]
            direction LR
            Agents["Agents (briefer, scoper, planner, retriever, writer)"]
            Rules["Rule Loader (G > L > U)"]
            Router["Model Router (code thuan + effort.yaml)"]
            VaultMod["Vault & Context Pack (L0/L1/L2 + BM25)"]
            Verifier["Verifier (T1/T2 code + T3 LLM + T4 rule)"]
        end

        subgraph Storage["Local Persistence"]
            direction LR
            DB[("SQLite WAL + FTS5")]
            FS["vault/ (MD artifacts, sources cache, notes)"]
        end

        Ollama["Ollama Runtime (toi da 1 model local)"]
        Connectors["Connectors (local_files, eurlex, scholar, vbpl*)"]
    end

    CloudLLM["Cloud LLM API (free/hybrid/paid - tuy profile)"]
    ExtAPIs["Nguon ngoai (EUR-Lex, Semantic Scholar, vbpl.vn*)"]

    User --> CLI
    User --> UI
    CLI -->|"HTTP + SSE"| API
    UI -->|"HTTP + SSE"| API

    API --> Lock
    Sched -->|"daily_digest (low)"| Lock
    Lock --> Engine

    Engine --> Agents
    Engine --> Rules
    Engine --> Router
    Engine --> VaultMod
    Engine --> Verifier

    Engine --> DB
    Engine --> FS
    VaultMod --> DB
    VaultMod --> FS
    Sched --> DB
    Verifier --> DB
    Verifier --> Connectors

    Router -->|"profile free-local / tier local"| Ollama
    Router -->|"profile free/hybrid/paid (co disclose)"| CloudLLM
    Connectors --> ExtAPIs
```

**Bất biến kiến trúc (Architectural Invariants):**
1. **Không nguồn ngoài trực tiếp:** Mọi tương tác nguồn bên ngoài bắt buộc đi qua `Connector` + cache `vault/sources/`.
2. **Không bypass Verifier:** Mọi đầu ra có nhận định/nguồn bắt buộc đi qua bước 7 (`Verifier`) trước khi ghi `final.md` và trả về người dùng.
3. **Một model local duy nhất tại một thời điểm:** Tác vụ tương tác và tác vụ lịch phải đi qua `Single-Run Execution Queue`.
4. **Dữ liệu cục bộ mặc định:** Bind `127.0.0.1`, token nội bộ, không ghi API key hay nội dung prompt thô vào log mặc định.
5. **Tách trạng thái & nội dung:** Trạng thái điều phối/truy vấn/chống trùng/kiểm toán lưu trong SQLite; nội dung dài người đọc được và checkpoint từng bước lưu bằng Markdown/JSON trên `vault/`.

---

## 3. Ràng buộc phi chức năng (NFRs) & mục tiêu kiểm định

| Nhóm | Yêu cầu / Ngưỡng | Cách thực thi thiết kế | Cách kiểm tra sau code |
|---|---|---|---|
| **Độ chính xác nguồn** | `delivered_fabricated_rate = 0` trên golden set; `label_coverage = 100%` | Verifier tầng 1–2 bằng code; loại bỏ `FABRICATED` trước khi xuất `final.md`; DB CHECK constraint | `pytest tests/golden`, test adversarial cài sẵn nguồn bịa |
| **Quote match** | ≥ 95% trích dẫn nguyên văn hiển thị khớp nguồn | Chuẩn hóa Unicode NFC, `casefold`, giữ dấu tiếng Việt, `rapidfuzz.fuzz.partial_ratio >= 95` | Unit test cặp đúng/sai/gần đúng + báo cáo `verification.md` |
| **Tài nguyên (RAM/Disk)** | Tổng RAM (app + Ollama) ≤ 6GB trên máy 8GB; ổ cứng ≤ 25GB trống | Chạy tuần tự, Single-Run Queue, không nạp `torch`/embedding nặng ở v1, cache giới hạn dung lượng | Đo RSS tiến trình API + `ollama ps` + kích thước `vault/` |
| **Độ tin cậy dữ liệu** | Không hỏng file/DB khi crash hoặc tắt máy đột ngột | SQLite `WAL` + `busy_timeout` + `foreign_keys=ON`; atomic write (`.tmp` → `os.replace`); checkpoint theo bước | Test kill giữa bước rồi resume; kiểm tra integrity DB |
| **Lập lịch (Catch-up)** | Chạy đúng giờ hoặc chạy bù **đúng 1 lần** trong `max_age_hours`; không gửi trùng | `UNIQUE(schedule_id, due)` trong `schedule_runs`; `PK(schedule_id, source_id)` trong `sent_items` | Giả lập đồng hồ + restart app + chạy lặp |
| **Bảo mật & Riêng tư** | `127.0.0.1` only; `free-local` không rò dữ liệu ra cloud; secret không vào log/vault | Middleware kiểm tra host + local bearer token; egress guard tại `Model Router`; log scrubber | Test gọi không token (401), test `free-local` chặn cloud |
| **Khả năng mở rộng (v2/v3)** | Đổi DB/UI/thêm nhánh IT không viết lại core | Interface `Storage`, `Connector`, `LLMProvider`, FastAPI tách rời UI | Kiểm tra không import SQLite/Ollama trực tiếp trong agents |

---

## 4. Điểm khuyết & rủi ro phát hiện từ docs v0.1 (đã xử lý trong thiết kế)

| # | Phát hiện trong docs v0.1 | Mức độ | Giải pháp trong bộ System Design |
|---|---|---|---|
| G1 | `core-docs.md` §1/§10: API chạy run tương tác song song với APScheduler trên máy 8GB RAM → nguy cơ nạp 2 tác vụ Ollama đồng thời, vượt 6GB RAM | **Cao** | Bổ sung **Single-Run Execution Queue** (priority: `interactive` > `scheduled`), timeout và trạng thái `QUEUED` |
| G2 | `core-docs.md` §7: Chưa có bảng `artifacts`, `run_events`, `approvals`, `vault_notes`, `vault_note_links`, `eval_suite_runs` nên khó truy vết G-08, reconnect SSE và duyệt cổng `approve` | **Cao** | Bổ sung các bảng `[EXT]` trong [erd.md](./erd.md) để khóa auditability và resume |
| G3 | `core-docs.md` §7: Bảng `steps` thiếu `attempt`/`revision`, `claims` thiếu `revision` và `is_dropped`, khó tách kết quả giữa vòng draft đầu và vòng revise | **Trung bình** | Đánh phiên bản `attempt` trên `steps` và `revision` + `is_dropped` trên `claims` |
| G4 | `core-docs.md` §7: Bảng `sources` chưa có ràng buộc version theo `effective_from`/`content_hash`, dễ ghi đè phiên bản cũ của văn bản luật đã sửa đổi | **Cao** | Dùng `UNIQUE(connector, external_id, content_hash)` và `effective_from`/`effective_to`/`status` (phục vụ L-02, L-03) |
| G5 | `core-docs.md` §7: Bảng `sent_items` chưa chỉ định khóa chính kép → có thể gửi trùng khi race condition | **Trung bình** | `PRIMARY KEY (schedule_id, source_id)` và `UNIQUE(schedule_id, due)` trên `schedule_runs` |
| G6 | Mâu thuẫn nhỏ về tên profile: §4.4 ghi `free\|hybrid\|paid`, §5.1/§9 thêm `free-local` | **Thấp** | Chuẩn hóa enum đề xuất: `free-local \| free \| hybrid \| paid` (cần cập nhật §4.4 và `models.yaml`) |
| G7 | `core-docs.md` §15: `fabricated_rate = 0` dễ nhầm giữa tỷ lệ model sinh ra và tỷ lệ lọt vào đầu ra giao người dùng | **Trung bình** | Tách 2 chỉ số: `raw_fabricated_rate` (chẩn đoán model) và `delivered_fabricated_rate` (**bắt buộc = 0**) |
| G8 | `core-docs.md` §12: Chưa chốt payload của `POST /runs/{id}/approve` (nhất là từ chối/sửa feedback) và cổng cảnh báo khi gửi dữ liệu ra cloud (`free`/`hybrid`/`paid`) | **Trung bình** | Bổ sung cổng `cloud_egress` và contract phê duyệt trong [activity-diagrams.md](./activity-diagrams.md) & [workflow.md](./workflow.md) |
| G9 | `core-docs.md` §1: SQLite mặc định tắt foreign keys và có thể gặp `database is locked` khi FastAPI + Scheduler truy cập chung | **Cao** | Bắt buộc khởi tạo `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL` |

---

## 5. Ranh giới giữa v1 và v2 (định hướng dài hạn)

- **v1 (lõi hiện tại):** Nhánh nghiên cứu luật VN–EU, 100% Python, SQLite + FTS5, CLI + FastAPI cục bộ, pipeline 7 bước, verifier T1–T4, vault L0/L1/L2, APScheduler + catch-up, golden set ≥ 50 case.
- **v2 (mở rộng giữ nguyên core):** Nhánh IT (bảng mở rộng trong [erd.md](./erd.md) §8), giao diện Tauri/Web local dùng lại API §12, adapter MCP, kênh gửi email/Telegram, embedding vector tùy chọn hoặc daemon Rust nếu số đo v1 chứng minh cần thiết.
- **v3 (public):** Thay lớp `Storage` từ SQLite sang DB server (ví dụ PostgreSQL), thêm tài khoản/RBAC/tenant, rà soát pháp lý nguồn dữ liệu.

---

## 6. Tài liệu mở cần chốt với chủ dự án

1. Xác nhận giả định **A1** (`v1` chỉ làm nhánh luật VN–EU).
2. Xác nhận việc chấp nhận các bảng/cột `[EXT]` trong [erd.md](./erd.md) để cập nhật vào `core-docs.md` §7 & §18 (ADR).
3. Kết quả 4 spike Sprint 0 (`eurlex`, `scholar`, `vbpl`, `ollama baseline`) trong `docs/spikes/` trước khi chốt connector v1 và ngưỡng timeout/RAM chính thức.

# ERD & Mô hình Dữ liệu — AgentForge Research

> Căn cứ từ [core-docs.md](../core-docs.md) §7, §8, §10, §11, §15.
> Quy ước đánh dấu:
> - **`[BASE]`**: Bảng/cột đã được định nghĩa trong `core-docs.md` §7.
> - **`[EXT]`**: Đề xuất mở rộng để bảo đảm độ tin cậy, kiểm toán (G-08), resume, versioning luật (L-02/L-03), chống trùng và SSE reconnect. Cần xác nhận và ghi vào `core-docs.md` §18 trước khi code Sprint 1.

---

## 1. Sơ đồ ERD tổng thể (v1 Core — SQLite)

```mermaid
erDiagram
    RUNS ||--o{ STEPS : "executes"
    RUNS ||--o{ ARTIFACTS : "produces"
    RUNS ||--o{ CLAIMS : "contains"
    RUNS ||--o{ APPROVALS : "gated_by"
    RUNS ||--o{ RUN_EVENTS : "emits"
    RUNS ||--o{ USAGE : "records"
    RUNS ||--o{ SCHEDULE_RUNS : "triggered_as"
    RUNS ||--o{ EVAL_RESULTS : "evaluated_by"

    STEPS ||--o{ ARTIFACTS : "generates"
    STEPS ||--o{ CLAIMS : "creates"
    STEPS ||--o{ USAGE : "consumes"
    STEPS ||--o{ STEP_SOURCES : "cites_or_reads"

    SOURCES ||--o{ CLAIMS : "evidences"
    SOURCES ||--o{ STEP_SOURCES : "used_in"
    SOURCES ||--o{ SENT_ITEMS : "deduped_in"

    SCHEDULES ||--o{ SCHEDULE_RUNS : "schedules"
    SCHEDULES ||--o{ SENT_ITEMS : "tracks_sent"

    VAULT_NOTES ||--o{ VAULT_NOTE_LINKS : "links_from"
    VAULT_NOTES ||--o{ VAULT_NOTE_LINKS : "links_to"
    VAULT_NOTES ||--o{ RUN_CONTEXT_NOTES : "included_in"
    RUNS ||--o{ RUN_CONTEXT_NOTES : "packs"

    EVAL_SUITE_RUNS ||--o{ EVAL_RESULTS : "aggregates"

    RUNS {
        TEXT id PK "[BASE] UUID/ULID"
        TEXT created "[BASE] ISO8601 UTC"
        TEXT updated "[EXT] ISO8601 UTC"
        TEXT domain "[BASE] law_vn|law_eu|law_compare|generic"
        TEXT effort "[BASE] low|medium|high"
        TEXT profile "[BASE+EXT] free-local|free|hybrid|paid"
        TEXT output_type "[EXT] summary|outline|idea_development|source_list|daily_digest"
        TEXT language "[EXT] vi|en"
        TEXT status "[BASE] lifecycle enum"
        TEXT current_step "[EXT] brief|scope|plan|router|context|execute|verify"
        TEXT pending_gate "[EXT] null|scope|plan|cloud_egress"
        INT revision_count "[EXT] default 0"
        INT max_revisions "[EXT] default 2"
        INT max_calls "[EXT] budget limit"
        REAL max_cost_usd "[EXT] budget limit"
        REAL total_cost_usd "[EXT] cached total"
        TEXT user_prompt "[BASE] prompt goc"
        TEXT error_message "[EXT] nullable"
        TEXT trigger_source "[EXT] api|cli|schedule|eval"
    }

    STEPS {
        TEXT id PK "[BASE] UUID/ULID"
        TEXT run_id FK "[BASE] -> runs.id"
        TEXT name "[BASE] brief|scope|plan|router|context|execute|verify"
        INT step_order "[EXT] 1..7"
        INT attempt "[EXT] 1..N cho revise loop"
        TEXT model "[BASE] ten model thuc te"
        TEXT provider "[EXT] ollama|openai_compat|mock"
        TEXT tier "[BASE] fast|smart|code"
        TEXT effort "[EXT] low|medium|high"
        TEXT status "[BASE] pending|running|done|skipped|failed"
        INT prompt_tokens "[BASE] default 0"
        INT completion_tokens "[BASE] default 0"
        REAL cost_usd "[BASE] default 0.0"
        TEXT error_message "[EXT] nullable"
        TEXT started "[BASE] ISO8601"
        TEXT ended "[BASE] ISO8601 nullable"
    }

    ARTIFACTS {
        TEXT id PK "[EXT] UUID/ULID"
        TEXT run_id FK "[EXT] -> runs.id"
        TEXT step_id FK "[EXT] -> steps.id nullable"
        TEXT name "[EXT] brief.md|scope.md|plan.md|run.yaml|context.md|draft.md|sources.json|verification.md|final.md"
        INT version "[EXT] tang khi revise"
        TEXT rel_path "[EXT] duong dan tuong doi trong vault/runs/<id>/"
        TEXT mime_type "[EXT] text/markdown|application/json|text/yaml"
        TEXT content_hash "[EXT] sha256"
        INT size_bytes "[EXT]"
        TEXT created_by_model "[EXT] truy vet G-08"
        TEXT created "[EXT] ISO8601"
    }

    SOURCES {
        TEXT id PK "[BASE] UUID/ULID"
        TEXT connector "[BASE] eurlex|scholar|vbpl|local_files"
        TEXT external_id "[BASE] CELEX|ECLI|DOI|so_hieu|file_id"
        TEXT title "[BASE]"
        TEXT url "[BASE] nullable"
        TEXT language "[EXT] vi|en|fr|..."
        TEXT retrieved "[BASE] ISO8601"
        TEXT content_hash "[BASE] sha256 van ban"
        TEXT cache_path "[BASE] vault/sources/<hash>.txt"
        TEXT meta_path "[EXT] vault/sources/<hash>.json"
        TEXT effective_from "[BASE] ISO8601 date nullable"
        TEXT effective_to "[EXT] ISO8601 date nullable"
        TEXT status "[BASE] active|amended|repealed|unknown"
        TEXT locators_index_json "[EXT] map locator -> offset/line"
    }

    STEP_SOURCES {
        TEXT step_id PK,FK "[EXT] -> steps.id"
        TEXT source_id PK,FK "[EXT] -> sources.id"
        TEXT role "[EXT] retrieved|verified|context"
    }

    CLAIMS {
        TEXT id PK "[BASE] UUID/ULID"
        TEXT run_id FK "[BASE] -> runs.id"
        TEXT step_id FK "[EXT] -> steps.id"
        INT revision "[EXT] 0..max_revisions"
        TEXT text "[BASE] noi dung nhan dinh/trich dan"
        TEXT kind "[BASE] QUOTE|PARAPHRASE|ANALYSIS"
        TEXT label "[BASE] VERIFIED_QUOTE|VERIFIED_SOURCE|UNVERIFIED|UNSUPPORTED|FABRICATED"
        TEXT source_id FK "[BASE] -> sources.id nullable"
        TEXT locator "[BASE] Dieu/Khoan/Diem/Article nullable"
        REAL match_score "[EXT] 0..100 rapidfuzz score"
        INT max_tier_checked "[EXT] 1|2|3|4"
        INT is_dropped "[EXT] 1 neu FABRICATED bi loai khoi final.md"
        TEXT rule_violations_json "[EXT] mang rule ID vi du ['L-01','L-02']"
        TEXT note "[BASE] ghi chu xac minh/khop gan dung"
    }

    APPROVALS {
        TEXT id PK "[EXT] UUID/ULID"
        TEXT run_id FK "[EXT] -> runs.id"
        TEXT gate "[EXT] scope|plan|cloud_egress"
        TEXT decision "[EXT] approved|rejected"
        TEXT payload_hash "[EXT] sha256 artifact/egress da duyet"
        TEXT feedback "[EXT] nullable"
        TEXT decided_by "[EXT] user|cli|api"
        TEXT decided_at "[EXT] ISO8601"
    }

    RUN_EVENTS {
        INTEGER id PK "[EXT] AUTOINCREMENT"
        TEXT run_id FK "[EXT] -> runs.id"
        INT seq "[EXT] thu tu tang dan trong run"
        TEXT event_type "[EXT] step_started|step_done|gate_required|revised|warning|error|completed"
        TEXT payload_json "[EXT] du lieu SSE (khong chua secret)"
        TEXT created "[EXT] ISO8601"
    }

    SCHEDULES {
        TEXT id PK "[BASE] slug id vi du daily-digest-privacy"
        TEXT spec_path "[BASE] vault/profile/schedules/<id>.yaml"
        TEXT cron "[EXT] cron expr mirror tu YAML"
        TEXT timezone "[EXT] Asia/Ho_Chi_Minh"
        INT enabled "[BASE] 0|1"
        INT catch_up_enabled "[EXT] 0|1"
        INT catch_up_max_hours "[EXT] default 12"
        TEXT last_run "[BASE] ISO8601 nullable"
        TEXT next_run "[BASE] ISO8601 nullable"
        TEXT updated "[EXT] ISO8601"
    }

    SCHEDULE_RUNS {
        TEXT id PK "[BASE] UUID/ULID"
        TEXT schedule_id FK "[BASE] -> schedules.id"
        TEXT run_id FK "[BASE] -> runs.id nullable"
        TEXT due "[BASE] ISO8601 moc den han"
        TEXT started "[BASE] ISO8601 nullable"
        TEXT ended "[EXT] ISO8601 nullable"
        INT is_catch_up "[EXT] 0|1"
        TEXT status "[BASE] queued|running|done|failed|skipped_budget|skipped_expired"
        TEXT error_message "[EXT] nullable"
    }

    SENT_ITEMS {
        TEXT schedule_id PK,FK "[BASE] -> schedules.id"
        TEXT source_id PK,FK "[BASE] -> sources.id"
        TEXT sent "[BASE] ISO8601"
        TEXT schedule_run_id FK "[EXT] -> schedule_runs.id nullable"
    }

    VAULT_NOTES {
        TEXT id PK "[EXT] note id / slug"
        TEXT rel_path "[EXT] vault/notes/...md"
        TEXT title "[EXT]"
        TEXT tags_json "[EXT]"
        TEXT l0 "[EXT] tom tat 1 dong"
        TEXT l1 "[EXT] tom tat 3-5 cau"
        TEXT content_hash "[EXT] sha256 noi dung L2"
        INT token_est_l0 "[EXT]"
        INT token_est_l1 "[EXT]"
        INT token_est_l2 "[EXT]"
        TEXT updated "[EXT] ISO8601"
    }

    VAULT_NOTE_LINKS {
        TEXT from_note_id PK,FK "[EXT] -> vault_notes.id"
        TEXT to_note_id PK,FK "[EXT] -> vault_notes.id"
    }

    RUN_CONTEXT_NOTES {
        TEXT run_id PK,FK "[EXT] -> runs.id"
        TEXT note_id PK,FK "[EXT] -> vault_notes.id"
        TEXT level_included "[EXT] L0|L1|L2"
        INT rank_order "[EXT]"
    }

    USAGE {
        TEXT id PK "[BASE] dong bo usage.py"
        TEXT run_id FK "[BASE] -> runs.id nullable"
        TEXT step_id FK "[EXT] -> steps.id nullable"
        TEXT provider "[BASE] ollama|openai_compat|..."
        TEXT model "[BASE]"
        INT is_cloud "[EXT] 0|1 kiem toan G-07"
        INT prompt_tokens "[BASE]"
        INT completion_tokens "[BASE]"
        REAL cost_usd "[BASE]"
        TEXT ts "[BASE] ISO8601"
    }

    EVAL_SUITE_RUNS {
        TEXT id PK "[EXT] UUID/ULID"
        TEXT profile "[EXT]"
        TEXT git_commit "[EXT] nullable"
        TEXT model_snapshot_json "[EXT]"
        INT total_cases "[EXT]"
        REAL raw_fabricated_rate "[EXT] chan doan model"
        REAL delivered_fabricated_rate "[EXT] BAT BUOC = 0"
        REAL quote_match_rate "[EXT] muc tieu >= 0.95"
        REAL label_coverage "[EXT] BAT BUOC = 1.0"
        REAL source_recall_at_k "[EXT]"
        TEXT created "[EXT] ISO8601"
    }

    EVAL_RESULTS {
        TEXT id PK "[BASE] UUID/ULID"
        TEXT suite_run_id FK "[EXT] -> eval_suite_runs.id nullable"
        TEXT case_id "[BASE] ID trong tests/golden/*.yaml"
        TEXT run_id FK "[BASE] -> runs.id"
        INT passed "[EXT] 0|1"
        TEXT metrics_json "[BASE] JSON chi so tung case"
        TEXT ts "[BASE] ISO8601"
    }
```

> **Lưu ý về `usage`:** Bảng `usage` đã tồn tại một phần trong `usage.py` (theo `core-docs.md` §3, §7). Khi tái cấu trúc ở Sprint 1, cần đọc `usage.py` hiện có để **giữ nguyên tương thích cột cũ** và chỉ migration bổ sung `step_id`/`is_cloud` nếu cần.

---

## 2. Chỉ mục FTS5 cho Vault (tìm kiếm BM25 nhẹ RAM)

Không nằm trong `erDiagram` vì là virtual table của SQLite:

```sql
CREATE VIRTUAL TABLE vault_notes_fts USING fts5(
    note_id UNINDEXED,
    title,
    tags,
    l0,
    l1,
    body,
    tokenize = 'unicode61 remove_diacritics 0'
);
```

> [!TIP]
> **Quan trọng cho tiếng Việt pháp lý:** Dùng `remove_diacritics 0` (hoặc cấu hình kiểm nghiệm riêng ở Sprint 6) để **giữ dấu tiếng Việt**, tránh nhầm các thuật ngữ pháp lý khác dấu. Khi `vault_notes.content_hash` không đổi, **không gọi lại model tóm tắt `l0`/`l1` và không re-index FTS5**.

---

## 3. Ràng buộc & Indexes bắt buộc

| Bảng | Constraint / Index | Mục đích |
|---|---|---|
| `runs` | `CHECK(effort IN ('low','medium','high'))`, `CHECK(profile IN ('free-local','free','hybrid','paid'))`, `CHECK(status IN ('queued','running','waiting_approval','revising','completed','completed_with_warnings','failed','cancelled','budget_exceeded'))` | Chặn ghi trạng thái/profile sai enum |
| `runs` | `INDEX idx_runs_status_created ON runs(status, created DESC)` | Truy vấn hàng đợi Single-Run Queue và lịch sử |
| `steps` | `UNIQUE(run_id, name, attempt)` | Chống ghi trùng cùng bước trong cùng một lượt attempt |
| `steps` | `INDEX idx_steps_run_order ON steps(run_id, step_order, attempt)` | Dựng timeline từng run và SSE replay |
| `artifacts` | `UNIQUE(run_id, name, version)` | Cho phép giữ lịch sử phiên bản `draft.md` khi revise |
| `sources` | `UNIQUE(connector, external_id, content_hash)` | **Cho phép lưu nhiều phiên bản sửa đổi của cùng một văn bản luật**, đồng thời dedupe bản giống hệt |
| `sources` | `INDEX idx_sources_lookup ON sources(connector, external_id, effective_from)` | Tìm nhanh phiên bản hiệu lực tại `date_cutoff` (L-02/L-03) |
| `claims` | `CHECK(kind IN ('QUOTE','PARAPHRASE','ANALYSIS'))`, `CHECK(label IN ('VERIFIED_QUOTE','VERIFIED_SOURCE','UNVERIFIED','UNSUPPORTED','FABRICATED'))`, `CHECK((label = 'FABRICATED' AND is_dropped = 1) OR (label != 'FABRICATED'))` | Khóa cứng ở tầng DB: **mọi `FABRICATED` bắt buộc gắn `is_dropped = 1`** |
| `claims` | `INDEX idx_claims_run_rev ON claims(run_id, revision, label)` | Tổng hợp báo cáo `verification.md` & API `/runs/{id}/verification` |
| `run_events` | `UNIQUE(run_id, seq)` | Hỗ trợ `Last-Event-ID` trên SSE không mất/trùng sự kiện |
| `schedule_runs` | `UNIQUE(schedule_id, due)` | **Chống chạy bù/chạy định kỳ trùng** cho cùng một mốc `due` |
| `sent_items` | `PRIMARY KEY (schedule_id, source_id)` | **Chống gửi trùng nguồn** trên bản tin (atomic `INSERT OR IGNORE`) |
| `usage` | `INDEX idx_usage_ts ON usage(ts DESC)`, `INDEX idx_usage_run ON usage(run_id)` | Tối ưu `GET /usage` và kiểm soát ngân sách theo lần chạy |
| `eval_results` | `INDEX idx_eval_suite_case ON eval_results(suite_run_id, case_id)` | So sánh hồi quy giữa hai lần chạy golden set |

---

## 4. Quy ước ánh xạ SQLite ↔ Hệ thống tệp (`vault/`)

| Thực thể DB | Đường dẫn tệp chuẩn | Quy tắc an toàn & toàn vẹn |
|---|---|---|
| `runs` + `artifacts` | `vault/runs/<run_id>/<name>` | Validate `run_id` và `name` bằng allowlist/basename để **chặn path traversal**. Ghi qua file `.tmp` rồi `os.replace()`. |
| `sources` | `vault/sources/<content_hash>.txt` + `.json` | Lưu **content-addressed theo SHA-256** để nhiều run dùng chung không tốn ổ cứng (~25GB trống). |
| `vault_notes` | `vault/notes/<slug>.md` + `vault/INDEX.md` | File markdown là **nguồn sự thật**; DB SQLite/FTS5 là chỉ mục có thể tái dựng lại (`rebuild index`). |
| `schedules` | `vault/profile/schedules/<id>.yaml` | YAML là cấu hình gốc; `schedules` table đồng bộ khi startup và qua API `POST/PATCH /schedules`. |
| SQLite DB | `vault/.index/agentforge.db` | Tạo backup xoay vòng trước khi chạy migration schema. |

> [!CAUTION]
> **Không lưu** API key, token đăng nhập hay secret vào bất kỳ bảng SQLite nào hoặc thư mục `vault/`.

---

## 5. Cấu hình SQLite bắt buộc khi khởi tạo kết nối

```sql
PRAGMA journal_mode = WAL;          -- Đọc (API/SSE) không chặn ghi (Pipeline/Scheduler)
PRAGMA synchronous = NORMAL;        -- Cân bằng an toàn & tốc độ trên ổ cứng laptop
PRAGMA foreign_keys = ON;           -- SQLite mặc định TẮT FK, bắt buộc bật
PRAGMA busy_timeout = 5000;         -- Chờ tối đa 5s khi gặp tranh chấp khóa ghi
PRAGMA temp_store = MEMORY;         -- Nhẹ đĩa, kiểm soát cache size bên dưới
PRAGMA cache_size = -16000;         -- Giới hạn page cache SQLite ~16MB (bảo vệ RAM 8GB)
```

---

## 6. Chiến lược `Storage` trừu tượng & Migration

Để v3 có thể đổi SQLite sang PostgreSQL mà không sửa business logic (`core-docs.md` §1, `plan.md` §4):
- Định nghĩa interface `StorageProtocol` (hoặc các repository theo domain: `RunRepo`, `SourceRepo`, `ClaimRepo`, `ScheduleRepo`, `VaultIndexRepo`, `EvalRepo`, `UsageRepo`).
- Không rò SQL thô ra `pipeline/`, `agents/`, `verify/`, `api/`.
- Quản lý schema version bằng bảng `schema_migrations(version INT PK, applied_at TEXT, checksum TEXT)`.
- Mọi thay đổi schema đi qua script migration idempotent trong `src/agentforge/storage/migrations/`.
- Đề xuất dùng **UUIDv7 hoặc ULID** cho `id` để vừa duy nhất toàn cục vừa sắp xếp theo thời gian (tốt cho SQLite B-Tree index).

---

## 7. Quy tắc xóa & lưu giữ (Retention & Cleanup)

Vì máy mục tiêu chỉ có **~25GB trống**:
- `runs`: xóa run → `ON DELETE CASCADE` với `steps`, `artifacts`, `claims`, `approvals`, `run_events`, `run_context_notes`. Giữ `usage` (đặt `run_id = NULL` bằng `ON DELETE SET NULL`) để không sai lệch tổng chi phí.
- `sources`: **không cascade delete** theo run; dọn theo chính sách LRU/TTL (ví dụ lệnh `agentforge vault gc`) cho nguồn không được tham chiếu bởi `claims` hoặc `sent_items`.
- `run_events`: giữ đầy đủ cho run đang chạy; tùy chọn nén/cắt gọn event trung gian với run cũ đã hoàn tất quá N ngày.
- `vault/runs/<run_id>/`: dọn các bản `.tmp` mồ côi khi app khởi động lại.

---

## 8. Định hướng mở rộng ERD cho nhánh IT (v2 — chưa tạo bảng ở v1)

Không tạo trong SQLite v1 để giữ schema gọn; đây là khung định hướng cho Sprint I1 (`plan.md` §3):
- `code_projects(id, repo_path, default_branch, venv_path, created)`
- `code_sprints(id, project_id, branch_name, status, task_count, file_count)` — ràng buộc `task_count <= 5`, `file_count <= 8`.
- `sandbox_runs(id, sprint_id, run_id, command, exit_code, duration_ms, network_enabled, stdout_path)` — luôn mặc định `network_enabled = 0`.

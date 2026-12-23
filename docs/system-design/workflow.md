# Workflow Chính (AI Execution) & Khung Kiểm Định System/Server — AgentForge Research

> Tài liệu này quy định hai vòng lặp dài hạn của dự án:
> 1. **Workflow vận hành AI Coder** cho từng sprint/task (`§1`–`§3`).
> 2. **Quy trình kiểm tra System & Server sau mỗi lần code xong** để đánh giá độ tin cậy, an toàn, hiệu năng và tối ưu hóa (`§4`–`§5`).

---

## 1. Workflow chính cho AI thực thi mỗi Sprint (Development Loop)

```mermaid
flowchart TD
    S0(["Bat dau Sprint N"])
    ReadIdx["1. Doc INDEX core-docs.md + muc Sprint N (plan.md) + doc system-design lien quan"]
    GateSpike{"Sprint dung API ngoai / model chua co spike?"}
    StopAsk(["Dung lai, thuc hien spike ghi docs/spikes/ hoac hoi nguoi dung"])
    ScopeCheck{"<= 5 task va <= 8 file thay doi?"}
    SplitSprint["Tach thanh 2 sprint nho"]

    DesignCheck["2. Kiem tra contract: schema (erd.md), flow (activity-diagrams.md), rule (G/L/U)"]
    Code["3. Trien khai code theo module (type hints, pydantic, logging, khong hard-code model)"]
    UnitTest["4. Chay pytest (unit + integration voi MockProvider & fixture)"]
    TestGreen{"pytest xanh?"}
    FixWithTest["Viet test tai hien loi -> sua code -> chay lai"]

    StartSrv["5. Khoi chay uvicorn (127.0.0.1) + chay smoke/API probes (httpx/curl)"]
    SrvCheck{"API & reliability probes dat?"}

    Audit["6. Chay System & Server Audit Checklist (§4) - do RAM, DB integrity, security, rules"]
    AuditPass{"Dat nguong? (khong co loi Blocker/Critical)"}
    Optimize["Sua loi do tin cay / toi uu diem nghen"]

    SyncDocs["7. Cap nhat plan.md (tick), CHANGELOG.md, core-docs.md neu doi contract, luu review docs/reviews/"]
    Done(["Hoan tat Sprint N - san sang review/merge"])

    S0 --> ReadIdx --> GateSpike
    GateSpike -->|"Thieu spike"| StopAsk
    GateSpike -->|"Da co"| ScopeCheck
    ScopeCheck -->|"Vuot"| SplitSprint --> DesignCheck
    ScopeCheck -->|"Dat"| DesignCheck

    DesignCheck --> Code --> UnitTest --> TestGreen
    TestGreen -->|"Do"| FixWithTest --> UnitTest
    TestGreen -->|"Xanh"| StartSrv --> SrvCheck
    SrvCheck -->|"Loi"| FixWithTest
    SrvCheck -->|"Dat"| Audit --> AuditPass
    AuditPass -->|"Chua dat"| Optimize --> UnitTest
    AuditPass -->|"Dat"| SyncDocs --> Done
```

**Luật cứng cho AI coder (khóa chống lệch hướng):**
- **Không đoán endpoint ngoài** khi chưa có file kết luận `GO` trong `docs/spikes/`.
- **Không bao giờ tắt Verifier** hoặc hạ ngưỡng kiểm duyệt chỉ để pass demo.
- **Không đổi schema/API/artifact format** khi chưa cập nhật `core-docs.md` và ghi ADR (§18).
- **Mỗi lỗi phải đi theo vòng:** tái hiện bằng case → viết test đỏ → sửa → test xanh → thêm vào golden set (nếu lỗi hành vi AI/nguồn).

---

## 2. Runtime Sequence — Request tới Delivery (API / SSE / Approval)

```mermaid
sequenceDiagram
    autonumber
    participant Client as CLI / UI (Local)
    participant API as FastAPI (127.0.0.1)
    participant Auth as Local Token Guard
    participant DB as SQLite (WAL)
    participant Q as Single-Run Queue
    participant Eng as Pipeline Engine
    participant Ver as Verifier (T1-T4)

    Client->>API: POST /runs {prompt, effort, domain, profile}
    API->>Auth: Kiem tra Bearer token noi bo
    Auth-->>API: Hop le (401 neu sai/thieu)
    API->>DB: INSERT runs(status=queued)
    API->>Q: Enqueue run_id (priority=interactive)
    API-->>Client: 202 Accepted {run_id, status: "queued"}

    Client->>API: GET /runs/{id}/events (SSE + Last-Event-ID?)
    API->>DB: Replay run_events where seq > last_id (neu reconnect)

    Q->>Eng: Cap slot thuc thi
    Eng->>DB: UPDATE runs status=running + emit run_events
    Eng-->>Client: SSE step_started / step_done

    opt Gate approval (plan / cloud_egress)
        Eng->>DB: UPDATE status=waiting_approval, pending_gate
        Eng-->>Client: SSE gate_required {gate, artifact/egress_preview}
        Client->>API: POST /runs/{id}/approve {gate, decision, feedback?}
        API->>Auth: Kiem tra token
        API->>DB: INSERT approvals + UPDATE status=running
        API-->>Client: 200 OK
    end

    Eng->>Ver: Kiem duyet draft.md + sources.json + scope.md
    Ver->>DB: Luu claims (nhan + is_dropped cho FABRICATED)
    Ver-->>Eng: verification.md + final.md (sach FABRICATED)
    Eng->>DB: UPDATE runs status=completed | completed_with_warnings
    Eng-->>Client: SSE completed {status, summary}

    Client->>API: GET /runs/{id}/artifacts/final.md
    Client->>API: GET /runs/{id}/verification
    API->>DB: Doc artifacts (check basename chong traversal) & claims
    API-->>Client: 200 OK
```

**Đề xuất contract chuẩn hóa cho `POST /runs/{id}/approve` (cần đồng bộ `core-docs.md` §12):**
```json
{
  "gate": "plan | scope | cloud_egress",
  "decision": "approved | rejected",
  "payload_hash": "sha256 cua artifact hoac egress preview da xem",
  "feedback": "tuy chon khi tu choi hoac ghi chu"
}
```
Kiểm tra `payload_hash` đảm bảo người dùng duyệt **đúng phiên bản** plan hoặc nội dung gửi ra cloud, chống race condition khi artifact bị đổi giữa lúc chờ duyệt.

---

## 3. Ma trận truy vết Rule → Cơ chế thực thi & kiểm thử

| Rule | Mô tả ngắn | Module / DB thực thi | Cách kiểm chứng |
|---|---|---|---|
| **NP-1 / G-01** | Không bịa nguồn, tác giả, số hiệu | `Verifier` T1–T2 + `claims` CHECK `(label='FABRICATED' AND is_dropped=1)` | Test cài sẵn nguồn/quote bịa → `delivered_fabricated_rate = 0` |
| **NP-1 / G-02** | Không tìm thấy thì nói không tìm thấy | `retriever` + `writer` prompt rule + `scope.md` | Golden case điều luật không tồn tại |
| **NP-2 / G-03** | Tách `QUOTE`, `PARAPHRASE`, `ANALYSIS` | `claims.kind` enum + format `final.md` | Assert 100% claim có `kind` hợp lệ |
| **NP-3** | Không xác minh được → `UNVERIFIED` | `Verifier` + `runs.status = completed_with_warnings` | `label_coverage = 100%` |
| **NP-4 / L-07** | Không tư vấn pháp lý ràng buộc | Post-processor `final.md` + T4 rule check | Test mọi đầu ra luật chứa chuỗi miễn trừ |
| **NP-5 / G-05** | Phản biện tiền đề sai có dẫn nguồn | `briefer`/`writer` + rule G-05 | Golden adversarial case tiền đề sai |
| **G-06** | Tuân thủ `scope.md` | `scoper` + `writer` + T4 rule check | Test độ dài, ngôn ngữ, `allowed_sources` |
| **NP-6 / G-07** | `free-local` không gửi dữ liệu ra ngoài | `Model Router` egress guard + `usage.is_cloud` + `cloud_egress` gate | Test `free-local` với mock cloud spy → 0 call |
| **G-08** | Truy vết model tạo từng artifact | `artifacts.created_by_model` + `steps.model` | Kiểm tra DB sau run có đủ model |
| **L-01..L-03** | Số hiệu, điều/khoản, hiệu lực tại `date_cutoff` | `sources(effective_from, effective_to, status)` + T2/T4 | Golden case luật hết hiệu lực/sửa đổi |
| **L-04** | Ghi ngôn ngữ bản EU & cảnh báo bản dịch | `sources.language` + `writer` + T4 | Test nguồn `en/fr` xuất bản dịch `vi` |
| **L-05..L-06** | Tách quy định vs phân tích; không nội suy | `claims.kind` + T3/T4 | Golden case đối kháng so sánh luật |
| **L-08** | Dẫn DOI/định danh ổn định | `scholar` connector + T1/T4 | Fixture Semantic Scholar |

---

## 4. Checklist Kiểm Tra System & Server (sau mỗi lần code xong)

Mỗi khi hoàn thành một sprint hoặc đợt sửa code quan trọng, chạy kiểm định theo **6 trụ cột** dưới đây và chấm trạng thái: **`PASS`**, **`WARN`**, hoặc **`FAIL` (blocker)**.

### 4.1 Chức năng, Contract & Kiểm duyệt (Correctness & Trust)
- [ ] `pytest` toàn bộ `unit/` và `integration/` xanh (không có test bị skip âm thầm).
- [ ] Các endpoint triển khai khớp đúng `core-docs.md` §12 và schema Pydantic.
- [ ] Bộ test cài sẵn nguồn bịa/quote sai/điều luật không tồn tại: **100% gắn `FABRICATED` và bị loại khỏi `final.md`**.
- [ ] Mọi nhận định trong `final.md` có nhãn xác minh hợp lệ (`label_coverage = 100%`).
- [ ] Không có tuyên bố pháp lý thiếu câu miễn trừ `L-07` (với domain luật).
- [ ] Khi chạy lại bước lỗi hoặc `eval` (từ Sprint 8): `delivered_fabricated_rate == 0`.

### 4.2 Độ tin cậy & Dữ liệu (Reliability & Integrity)
- [ ] SQLite bật đủ: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`, `cache_size=-16000`.
- [ ] `PRAGMA integrity_check` trả `ok` và `PRAGMA foreign_key_check` trả rỗng.
- [ ] Artifact được ghi theo kiểu atomic (`.tmp` → `os.replace`), không có file `.tmp` mồ côi sau run.
- [ ] Khi kill/lỗi giữa bước: trạng thái run không bị kẹt vĩnh viễn ở `running` (có cơ chế đánh dấu `failed` hoặc resume).
- [ ] Chạy thử 2 request gần đồng thời (`POST /runs` + scheduler trigger): Single-Run Queue xếp hàng đúng, **không chạy 2 tác vụ model local song song**, không gặp `database is locked`.
- [ ] (Từ Sprint 7) Catch-up chạy **đúng 1 lần** khi quá hạn trong `max_age_hours`; `sent_items` chặn gửi trùng.

### 4.3 Hiệu năng & Tài nguyên (Performance & 8GB RAM Guard)
- [ ] Peak RSS tiến trình API/CLI (chưa tính Ollama) trong ngưỡng hợp lý (mục tiêu v1: ≤ 350MB idle, ≤ 600MB khi xử lý file/cache).
- [ ] Tổng RAM (`app` + `Ollama`) **≤ 6GB** trên máy 8GB (`ollama ps` xác nhận tối đa **1 model** được nạp).
- [ ] Latency API cơ bản: `GET /health` p95 < 100ms, `GET /runs/{id}` p95 < 150ms, `GET /vault/search` p95 < 300ms (với vault v1).
- [ ] Context pack không vượt ngưỡng token (`fast` ≈ 4k, `smart` ≈ 8k); ghi chú có `hash` không đổi không gọi lại LLM tóm tắt.
- [ ] Không có phụ thuộc nặng ngoài kế hoạch (`torch`, thư viện embedding lớn...) trong `pyproject.toml`/`requirements*.txt`.
- [ ] Kích thước cache `vault/sources/` và DB được kiểm soát, không phình bất thường sau chạy lặp.

### 4.4 Bảo mật & Riêng tư (Security & Privacy)
- [ ] Server chỉ bind **`127.0.0.1`**, không bind `0.0.0.0`.
- [ ] Các route ngoài `/health` từ chối request thiếu/sai local token (`401`).
- [ ] `GET /runs/{id}/artifacts/{name}` chặn path traversal (`../`, `%2e%2e`, đường dẫn tuyệt đối → `400`/`404`).
- [ ] Quét log & thư mục `vault/`: **không chứa API key, bearer token, hay prompt thô** ở mức log mặc định.
- [ ] Profile `free-local` xác nhận `usage.is_cloud == 0` cho 100% lượt gọi.
- [ ] Mọi connector HTTP có timeout rõ ràng, giới hạn kích thước response tối đa (tránh OOM khi tải file quá lớn).

### 4.5 Vận hành Server & SSE (Observability & API Hygiene)
- [ ] `GET /health` phản ánh đúng trạng thái sống, phiên bản, trạng thái DB, trạng thái kết nối Ollama/model khả dụng (nhưng không leak secret).
- [ ] SSE `/runs/{id}/events` gửi đúng thứ tự `seq`, hỗ trợ reconnect với `Last-Event-ID`, và tự đóng kết nối sạch khi client ngắt hoặc run kết thúc (không leak task/FD).
- [ ] Xử lý graceful shutdown (SIGTERM/SIGINT): dừng APScheduler, giải phóng lock/slot, flush WAL sạch sẽ.
- [ ] Xử lý lỗi bên ngoài (mất mạng, HTTP 429/5xx, model chưa tải, hết quota) trả thông báo rõ ràng, không trả stacktrace nhạy cảm cho client.

### 4.6 Kiến trúc & Bảo trì (Code Quality & Docs Sync)
- [ ] Không rò SQL thô vào `agents/`, `pipeline/`, `verify/`, `api/` (đi qua `Storage` interface).
- [ ] Không hard-code tên model, giá, endpoint ngoài `config/*.yaml`.
- [ ] File thay đổi trong sprint tuân thủ giới hạn ≤ 5 task, ≤ 8 file (hoặc đã ghi rõ lý do tách/ngoại lệ).
- [ ] `plan.md`, `CHANGELOG.md`, `core-docs.md` (nếu đổi contract) đã được cập nhật đồng bộ.

---

## 5. Mẫu báo cáo kiểm định sau mỗi lần code (`docs/reviews/sprint-N-review.md`)

Khi người dùng yêu cầu kiểm tra system & server sau khi code xong, AI kiểm định sẽ xuất báo cáo theo mẫu ngắn gọn sau:

```markdown
# System & Server Audit — Sprint N (YYYY-MM-DD)

## 1. Kết luận tổng quan
- Trạng thái Gate: PASS | PASS WITH WARNINGS | FAIL (BLOCKER)
- Điểm tin cậy: X / 100 (theo 6 trụ cột §4)
- Rủi ro lớn nhất còn lại: ...

## 2. Kết quả đo thực tế (Server & Resource)
| Chỉ số | Ngưỡng | Đo thực tế | Trạng thái |
|---|---|---|---|
| `pytest` (unit/int) | 100% pass | ... | ... |
| `delivered_fabricated_rate` | 0 | ... | ... |
| Peak RAM (API + Ollama) | <= 6GB | ... | ... |
| `/health` latency | < 100ms | ... | ... |
| SQLite `integrity_check` | ok | ... | ... |
| Token auth / Path traversal | 401 / 400 | ... | ... |

## 3. Phát hiện (Findings)
| ID | Mức độ | Trụ cột | Mô tả & file:line | Khuyến nghị sửa / tối ưu |
|---|---|---|---|---|
| F-01 | Blocker/High/Med/Low | Reliability/Perf/Sec/... | ... | ... |

## 4. Đề xuất tối ưu hóa cho Sprint tiếp theo
1. ...
2. ...
```

**Thang quyết định Gate:**
- **`FAIL (BLOCKER)`**: Bất kỳ lỗi nào làm lọt `FABRICATED` vào `final.md`, rò dữ liệu ở `free-local`, lộ secret, hỏng DB, crash khi gọi API cơ bản, hoặc bind sai `0.0.0.0`.
- **`PASS WITH WARNINGS`**: Không có Blocker; còn điểm `WARN` về hiệu năng/latency/log/tài liệu cần xử lý ở sprint kế tiếp.
- **`PASS`**: Tất cả kiểm tra áp dụng cho sprint đạt ngưỡng, đủ điều kiện merge và chuyển sang sprint tiếp theo.

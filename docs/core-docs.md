# CORE DOCS — AgentForge Research

> Tài liệu tham chiếu ổn định cho AI coder và người phát triển. **Đọc `INDEX` trước, chỉ mở section cần dùng** để tiết kiệm token.
> Phiên bản: 0.1 · 2026-12-23. Mọi thay đổi contract/schema phải cập nhật file này và ghi vào §18.

## INDEX (một dòng mỗi mục)

| § | Nội dung |
|---|---|
| 1 | Ràng buộc phần cứng và stack |
| 2 | Kiến trúc tổng thể |
| 3 | Cấu trúc thư mục repo |
| 4 | Pipeline 7 bước và định dạng artifact |
| 5 | Quy tắc (rules) 3 tầng |
| 6 | Đặc tả kiểm duyệt (verification) |
| 7 | Mô hình dữ liệu (SQLite) |
| 8 | Vault và Context Pack |
| 9 | Model, tier, effort |
| 10 | Lịch tự động (scheduler) |
| 11 | Connector nguồn dữ liệu |
| 12 | API cục bộ |
| 13 | Nhánh IT (v2) |
| 14 | Bảo mật và sandbox |
| 15 | Chiến lược test và golden set |
| 16 | Quy ước cho AI coder |
| 17 | Ghi chú giao diện (hoãn) |
| 18 | Sổ quyết định (ADR) |

---

## 1. Ràng buộc và stack

**Máy mục tiêu:** RAM 8GB, ~25GB ổ cứng, thường không GPU. Chỉ nạp **1 model local tại một thời điểm**; chạy tuần tự, không song song.

| Lớp | Lựa chọn v1 | Ghi chú |
|---|---|---|
| Ngôn ngữ | **Python ≥ 3.10** | Rust chỉ thêm khi đo được nhu cầu (ADR-01) |
| LLM runtime | Ollama (local) + API tương thích OpenAI (cloud free/paid) | Đã có `OpenAICompatProvider` |
| Lưu trữ | SQLite (+ FTS5) và thư mục markdown | Một lớp `Storage` trừu tượng để sau đổi sang DB server |
| API cục bộ | FastAPI, bind `127.0.0.1` | UI tách rời, gọi qua API |
| Lập lịch | APScheduler trong tiến trình nền | Rust daemon để v2+ nếu cần |
| So khớp chuỗi | `rapidfuzz` | Cho quote match |
| Cấu hình | YAML + pydantic | |
| Test | pytest | |

Hạn chế phụ thuộc: không thêm thư viện nặng (torch, v.v.) vào v1. Embedding vector là **tùy chọn** ở v2, vì tốn RAM.

## 2. Kiến trúc

```
[UI (hoãn) / CLI]
        │  HTTP+SSE (127.0.0.1)
[Local API: FastAPI] ── [Scheduler (APScheduler)]
        │
[Pipeline Engine]  Brief → Scope → Plan → Router → Context → Execute → Verify
   │        │            │                 │          │
 [Agents] [Rules]   [Model Router]     [Vault]   [Verifier]
   │                     │                │          │
[Providers: Ollama / free cloud / paid]  [SQLite+MD] [Connectors: EUR-Lex, vbpl, Scholar, local files]
```

Nguyên tắc: **mọi tương tác với nguồn bên ngoài đi qua Connector; mọi nhận định đi qua Verifier trước khi tới người dùng.**

## 3. Cấu trúc thư mục repo

```
agentforge/
  config/
    models.yaml            # profile → tier → danh sách model (đã có)
    agents.yaml            # agent, workflow (đã có)
    effort.yaml            # định nghĩa low/medium/high (§9)
    domains/               # law_vn.yaml, law_eu.yaml, law_compare.yaml
    rules/                 # global.md, law_vn.md, law_eu.md
  src/agentforge/
    core/                  # config, providers, usage, budget   (phần đã có)
    pipeline/              # brief.py scope.py plan.py router.py context.py execute.py verify_step.py engine.py
    agents/                # briefer, scoper, planner, retriever, writer, ...
    connectors/            # base.py eurlex.py vbpl.py scholar.py local_files.py
    verify/                # quote_match.py locators.py support_check.py report.py
    vault/                 # store.py index.py context_pack.py
    scheduler/             # store.py runner.py
    api/                   # app.py routes/
    cli.py
  tests/
    unit/  integration/  golden/   # golden/*.yaml (§15)
  docs/
    brief.md  plan.md  core-docs.md
    spikes/                # kết quả thử nghiệm kỹ thuật (Sprint 0)
    decisions/             # ADR chi tiết nếu cần
  vault/                   # dữ liệu người dùng (gitignored)
```

Mã hiện có (`config.py`, `providers.py`, `usage.py`, `orchestrator.py`, `cli.py`) được **tái sử dụng**; `orchestrator.py` sẽ được tái cấu trúc thành `pipeline/engine.py`. Giữ nguyên: profile `free/hybrid/paid`, `FallbackChain`, giới hạn lượt gọi và ngân sách, bộ đo chi phí.

## 4. Pipeline 7 bước và artifact

Mỗi lần chạy có thư mục `vault/runs/<run_id>/`. Mỗi bước ghi một tệp; bước sau chỉ đọc tệp của bước trước và context pack.

| # | Bước | Artifact | Agent/Module |
|---|---|---|---|
| 1 | Dàn ý sau khi đọc prompt | `brief.md` | `briefer` |
| 2 | Chốt scope đầu ra + đặt rule | `scope.md` | `scoper` + rule loader |
| 3 | Lập plan (+ lịch) | `plan.md`, `schedule.yaml` (tùy chọn) | `planner` |
| 4 | Chọn effort + model | `run.yaml` | `router` (code, không cần LLM) |
| 5 | Dựng context pack từ vault | `context.md` | `context_pack` (code) |
| 6 | Thực thi | `draft.md`, `sources.json` | `retriever`, `writer` |
| 7 | Kiểm duyệt | `verification.md`, `final.md` | `verifier` (code + LLM) |

### 4.1 `brief.md`
```yaml
---
run_id: str
created: ISO8601
effort: low|medium|high
domain: law_vn|law_eu|law_compare|generic
language: vi|en
---
```
Thân: `## Ý định`, `## Thực thể/khái niệm chính`, `## Dàn ý đề xuất`, `## Câu hỏi làm rõ` (**tối đa 3**), `## Giả định`.

### 4.2 `scope.md`
```yaml
---
output_type: summary|outline|idea_development|source_list|daily_digest
length: {unit: words|pages|items, target: int}
language: vi|en
citation_style: str          # ví dụ "OSCOLA", "APA", "tự do"
allowed_sources: [eurlex, vbpl, scholar, local_files]
jurisdictions: [VN, EU]
date_cutoff: ISO8601|null    # lấy luật hiệu lực tại ngày này
forbidden: [list quy tắc cấm bổ sung]
must_include: [list]
---
```
Bước 2 **hợp nhất rule 3 tầng** (§5) và ghi vào thân tệp thành danh sách đánh số mà bước 7 sẽ kiểm tra từng điều.

### 4.3 `plan.md` (cấp lần chạy)
Mỗi bước: `id`, `agent`, `tier`, `effort`, `inputs`, `outputs`, `done_criteria`. Với `effort: high` hoặc task thay đổi dữ liệu, **người dùng duyệt plan** trước khi chạy (cổng `approve`).

### 4.4 `run.yaml`
```yaml
profile: free|hybrid|paid
steps:
  - id: s1
    tier: fast|smart
    effort: low|medium|high
    max_calls: int
limits: {max_cost_usd: float, max_calls: int}
```
Chọn **theo từng bước**, không chọn một lần cho cả tác vụ.

### 4.5 Đường tắt theo effort
- `low`: bỏ gọi planner ở bước 3. Code tạo kế hoạch mặc định và định tuyến theo `effort.yaml` để vẫn ghi đủ `plan.md` và `run.yaml`. Không duyệt với tác vụ chỉ đọc, kiểm duyệt tầng 1–2.
- `medium`: chạy đủ, plan không cần duyệt, tầng 3 lấy mẫu.
- `high`: chạy đủ, **duyệt plan**, tầng 3 cho mọi nhận định, dùng model thứ hai để kiểm nếu có.

### 4.6 Vòng sửa lỗi
Nếu bước 7 phát hiện lỗi sửa được, quay lại bước 6 kèm danh sách lỗi; tối đa `max_revisions` (mặc định 2). Hết lượt vẫn lỗi → giao kết quả với nhãn rõ ràng, không giấu.

## 5. Quy tắc (rules) 3 tầng

Thứ tự ưu tiên khi xung đột: **Toàn cục > Lĩnh vực > Người dùng.** Rule lưu ở `config/rules/*.md`, có ID để bước 7 báo cáo vi phạm theo ID.

### 5.1 Toàn cục (G)
- **G-01** Không bịa nguồn, tác giả, số hiệu, trích dẫn.
- **G-02** Không tìm thấy nguồn thì nêu rõ "không tìm thấy", không thay bằng nguồn gần giống.
- **G-03** Phân biệt `QUOTE` (nguyên văn), `PARAPHRASE` (diễn giải), `ANALYSIS` (phân tích của agent).
- **G-04** Nêu mức chắc chắn khi có nhiều cách hiểu.
- **G-05** Không chiều theo giả định sai của người dùng; phản biện có dẫn nguồn.
- **G-06** Tuân thủ `scope.md`; không thêm nội dung ngoài phạm vi.
- **G-07** Với profile `free-local`, không gửi dữ liệu người dùng ra ngoài.
- **G-08** Ghi lại model nào tạo artifact nào (phục vụ truy vết).

### 5.2 Luật (L) — áp dụng cho `law_vn`, `law_eu`, `law_compare`
- **L-01** Dẫn **tên văn bản + số hiệu + điều/khoản/điểm** (hoặc article/paragraph, CELEX/ECLI cho EU).
- **L-02** Ghi **trạng thái hiệu lực** và ngày hiệu lực tại thời điểm tra cứu (`date_cutoff`). Không xác định được → `UNVERIFIED`.
- **L-03** Không dùng điều luật đã hết hiệu lực hoặc bị thay thế mà không nói rõ.
- **L-04** Luật EU: ghi ngôn ngữ bản đã dùng; bản dịch do agent làm phải ghi "bản dịch của agent, không phải văn bản chính thức".
- **L-05** So sánh luật: tách rõ phần *quy định* (có dẫn nguồn) và phần *phân tích* (của agent).
- **L-06** Không nội suy điều luật hoặc án lệ không có trong nguồn đã truy xuất.
- **L-07** Mọi đầu ra kèm tuyên bố: "Hỗ trợ nghiên cứu, không phải tư vấn pháp lý."
- **L-08** Tài liệu học thuật: dẫn DOI hoặc định danh ổn định khi có.

### 5.3 Người dùng (U)
Lưu ở `vault/profile/style.md`: văn phong, định dạng, kiểu trích dẫn ưa thích, từ cấm. Không được vi phạm G và L.

## 6. Đặc tả kiểm duyệt (Verification)

**Nguyên tắc:** ưu tiên **code** hơn model. Cam kết thực tế: **0 nguồn bịa** (tầng 1–2) và **mọi nhận định có nhãn**. Không cam kết 0 lỗi suy luận.

### 6.1 Các tầng
1. **Tồn tại (code):** nguồn truy xuất được qua connector (DOI, CELEX, ECLI, URL, số hiệu).
2. **Có trong nguồn (code):** với `QUOTE`, đoạn trích phải xuất hiện trong văn bản nguồn đã tải; locator (điều/khoản/đoạn) phải tồn tại.
3. **Nguồn ủng hộ nhận định (LLM):** model kiểm tra nguồn có ủng hộ nhận định không. **Chỉ gắn nhãn, không coi là bằng chứng chắc chắn.**
4. **Kiểm rule:** đối chiếu từng rule G/L/U trong `scope.md`.
5. **Regression:** golden set (§15) chạy khi đổi prompt, model hoặc rule.

### 6.2 Nhãn

| Nhãn | Điều kiện | Xử lý khi giao |
|---|---|---|
| `VERIFIED_QUOTE` | Qua tầng 1–2 với trích nguyên văn | Hiển thị bình thường |
| `VERIFIED_SOURCE` | Qua tầng 1, diễn giải, tầng 3 đạt | Hiển thị bình thường |
| `UNVERIFIED` | Không truy xuất/kiểm được | Hiển thị **kèm cảnh báo** |
| `UNSUPPORTED` | Nguồn có thật nhưng tầng 3 cho là không ủng hộ | Hiển thị cảnh báo, ưu tiên sửa ở vòng revise |
| `FABRICATED` | Không tìm thấy nguồn, locator không tồn tại hoặc quote không khớp tại locator đã dẫn | **Loại khỏi `final.md`**, giữ trong báo cáo và ghi log |

### 6.3 Thuật toán quote match
1. Chỉ xét văn bản tại locator đã dẫn. Chuẩn hóa quote và đoạn nguồn bằng Unicode NFC, `casefold`, gộp khoảng trắng, chuẩn hóa dấu nháy và gạch ngang. **Giữ dấu tiếng Việt.** Hai chuỗi phải có nội dung.
2. Tìm chuỗi con nguyên văn. Nếu có nhiều vị trí khớp, cần ít nhất một vị trí vượt qua kiểm tra ở bước 4.
3. Nếu không có chuỗi con, dùng `rapidfuzz.fuzz.partial_ratio_alignment` để lấy điểm `partial_ratio` và phạm vi khớp. Cần đạt ít nhất **95/100**. Khi đạt cả bước 4, ghi “khớp gần đúng”.
4. Loại trường hợp đổi hoặc cắt số, thêm/bỏ phủ định trong đoạn khớp hay bỏ phủ định ngay trước câu trích. Chặn phần nối thêm bằng cách yêu cầu vùng khớp bao trọn quote. Với khớp gần đúng, đối chiếu cả số từ và độ tương đồng từng câu để một đoạn dài khớp không che khuất câu bịa ngắn.
5. Quote không đạt là `FABRICATED`, **kể cả khi locator có thật**. Tầng 3 không được đổi kết quả này. `UNSUPPORTED` chỉ dùng khi model đánh giá nguồn không ủng hộ nhận định. Nếu lỗi truy cập khiến không thể kiểm chứng, dùng `UNVERIFIED` kèm cảnh báo.

**Quyết định Sprint 4 ngày 02/01/2027** · Giữ ngưỡng 95 của [ADR-09](decisions/ADR-09-sprint-0.md) và bổ sung bước 4 theo quyết định của chủ dự án. Trong phép thử 12 cặp sai và 6 cặp hợp lệ, số cặp sai được cho qua giảm từ 11 xuống 0, không loại nhầm cặp hợp lệ nào. Đây là bộ thử nhỏ, chưa đo độ chính xác trên golden set đầy đủ. So khớp chữ không xác nhận hiệu lực hoặc tính đúng đắn của suy luận.

### 6.4 Báo cáo `verification.md`
Bảng: nhận định, nhãn, nguồn, locator, ghi chú, rule vi phạm (ID). Kèm tổng hợp: số nhận định theo nhãn, số nguồn bị loại.

## 7. Mô hình dữ liệu (SQLite)

```sql
runs(id TEXT PK, created TEXT, domain TEXT, effort TEXT, profile TEXT, status TEXT, user_prompt TEXT)
steps(id TEXT PK, run_id TEXT, name TEXT, model TEXT, tier TEXT, status TEXT,
      prompt_tokens INT, completion_tokens INT, cost_usd REAL, started TEXT, ended TEXT)
sources(id TEXT PK, connector TEXT, external_id TEXT, title TEXT, url TEXT,
        retrieved TEXT, content_hash TEXT, cache_path TEXT, effective_from TEXT, status TEXT)
claims(id TEXT PK, run_id TEXT, text TEXT, kind TEXT,          -- QUOTE|PARAPHRASE|ANALYSIS
       label TEXT, source_id TEXT, locator TEXT, note TEXT)
schedules(id TEXT PK, spec_path TEXT, enabled INT, last_run TEXT, next_run TEXT)
schedule_runs(id TEXT PK, schedule_id TEXT, run_id TEXT, due TEXT, started TEXT, status TEXT)
sent_items(schedule_id TEXT, source_id TEXT, sent TEXT)        -- chống gửi trùng
usage(...)                                                      -- đã có ở usage.py
eval_results(id TEXT PK, case_id TEXT, run_id TEXT, metrics_json TEXT, ts TEXT)
```
Tạo FTS5 cho nội dung ghi chú vault (§8). Dữ liệu trong `sources` + thư mục `vault/sources/` là bộ nhớ đệm nguồn đã tải.

## 8. Vault và Context Pack

### 8.1 Cấu trúc
```
vault/
  INDEX.md                      # tự sinh: mỗi ghi chú một dòng (L0)
  project/   goals.md  rules.md  glossary.md  decisions/
  profile/   topics/*.md  style.md
  notes/                        # ghi chú nguyên tử, liên kết [[tên]]
  sources/                      # văn bản nguồn đã tải + .json metadata
  runs/<run_id>/                # artifact của từng lần chạy
  .index/                       # SQLite FTS5 + hash
```

### 8.2 Ghi chú (front matter)
```yaml
---
id: str
title: str
tags: [..]
l0: "một dòng tóm tắt"
l1: "tóm tắt 3–5 câu"
links: [id, ...]
hash: sha256 của nội dung
updated: ISO8601
---
(nội dung đầy đủ = L2)
```

### 8.3 Dựng context pack
1. Nhận `step` + truy vấn (từ brief/scope/plan).
2. Tìm ứng viên: FTS5 (BM25) + láng giềng độ sâu 1 theo `links`.
3. Chọn: **L0 cho tất cả ứng viên**, **L1 cho top-k**, **L2 chỉ khi bước yêu cầu**.
4. Cắt theo ngân sách token: model `fast` local ≈ **4k**, model `smart` ≈ **8k** (cấu hình được). Ước lượng token = số ký tự / 4 (đủ cho v1; thay bằng tokenizer thật nếu cần).
5. Ghi `context.md` kèm danh sách ID ghi chú đã dùng (để truy vết).
6. **Tiết kiệm:** ghi chú có `hash` không đổi thì dùng lại `l0/l1` cũ, **không gọi model tóm tắt lại**.

## 9. Model, tier, effort

**Quyết định S0, 29/12/2026.** Chọn `qwen3:1.7b` cho cả `fast` và `smart` khi tích hợp Ollama cục bộ lần đầu. [Đo trên CPU](spikes/ollama.md) đạt 7/10 câu giả định, 6,42 token/s và khoảng 1383 MiB RAM đỉnh cho Ollama. Chỉ dùng có kiểm tra, không tự xác minh nội dung. Đây là lựa chọn cho router, chưa bật provider hay thay đổi cấu hình chạy. Xem [ADR-09](decisions/ADR-09-sprint-0.md).

- Agent chỉ biết `tier` (`fast`/`smart`); model cụ thể nằm ở `config/models.yaml` (đã có), gồm danh sách ưu tiên có fallback.
- Profile: `free` (Ollama + free tier cloud), `hybrid`, `paid`. Thêm profile `free-local` (chỉ Ollama, không gọi cloud) để thỏa G-07.
- **Tên model và giá thay đổi nhanh** → luôn kiểm tra tài liệu nhà cung cấp trước khi điền; không hard-code trong code.
- Router (bước 4) là **code thuần**, quyết định theo bảng `config/effort.yaml`:

| Bước | low | medium | high |
|---|---|---|---|
| Brief, Scope | fast | fast | smart |
| Plan | bỏ | fast | smart |
| Truy xuất/thực thi | fast | smart | smart |
| Kiểm tầng 3 | bỏ | lấy mẫu 30% | 100% |

Giới hạn mỗi lần chạy (`max_calls`, `max_cost_usd`) áp dụng như hiện có; lịch tự động có ngân sách riêng (§10).

## 10. Lịch tự động (scheduler)

`vault/profile/schedules/<id>.yaml`:
```yaml
id: daily-digest-privacy
cron: "0 7 * * *"
timezone: Asia/Ho_Chi_Minh
task: daily_digest
topic_ref: profile/topics/privacy-law.md
effort: low
budget: {max_calls: 6, max_cost_usd: 0.05}
delivery: [in_app, os_notification]
catch_up: {enabled: true, max_age_hours: 12}
```

Quy tắc:
- Tiến trình nền khởi động cùng app; nạp mọi lịch `enabled`.
- **Chạy bù:** khi khởi động, lịch có `next_run` đã qua và trong `max_age_hours` → chạy **đúng một lần** (không chạy N lần), rồi báo "đã chạy bù".
- **Chống trùng:** bảng `sent_items`; bản tin không gửi lại nguồn đã gửi.
- Mỗi lịch có ngân sách riêng; vượt ngưỡng thì dừng và báo.
- Pipeline `low`: kiểm tầng 1–2 (bắt buộc), tầng 3 bỏ.
- Lịch chỉ chạy khi máy bật: hiển thị rõ điều này trong giao diện.

## 11. Connector

Giao diện chung:
```python
class Connector(Protocol):
    name: str
    def search(self, query: str, filters: dict) -> list[SourceRef]: ...
    def fetch(self, ref: SourceRef) -> SourceDoc: ...        # văn bản đầy đủ + bản đồ locator
    def locator_exists(self, doc: SourceDoc, locator: str) -> bool: ...
```
`SourceDoc` gồm: `text`, `locators` (điều/khoản/đoạn → vị trí), `effective_from`, `status`, `language`, `retrieved`, `content_hash`.

| Connector | Nguồn | Trạng thái |
|---|---|---|
| `eurlex` | EUR-Lex / Cellar | [GO-có-điều-kiện](spikes/eurlex.md) · SPARQL theo CELEX và REST XHTML Anh/Pháp. Kiểm tra phiên bản, hiệu lực riêng. |
| `scholar` | Semantic Scholar API | [NO-GO không khóa](spikes/scholar.md) · Ba lần HTTP 429, chưa xác nhận DOI và abstract từ kết quả tìm thật. |
| `vbpl` | CSDL quốc gia về văn bản pháp luật | [NO-GO tự động](spikes/vbpl.md) · HTTP 403, chưa xác nhận điều khoản riêng và quyền truy cập máy. |
| `local_files` | PDF/docx/md người dùng tự nạp | Đường chính cho Việt Nam và dự phòng cho EU. Triển khai ở S3.2. |

Quy tắc: chưa có spike xác nhận thì **không** viết connector dựa trên giả định về endpoint. Ưu tiên HTTP trực tiếp; adapter MCP là tùy chọn ở v2.

## 12. API cục bộ (FastAPI, `127.0.0.1`)

**Lập kế hoạch ngoại tuyến (S2).** Chạy server từ thư mục dự án với `AGENTFORGE_PROVIDER=mock` và `AGENTFORGE_TOKEN`. Nếu không chọn provider, `POST /runs` giữ hành vi tạo run rỗng của S1. Các route run yêu cầu Bearer token.

- `POST /runs` giữ nguyên body và trả 202 với `run_id` và `status`. Chế độ mock hoàn tất bước 1–4 trước khi trả. `queued` với bốn bản ghi bước nghĩa là sẵn sàng cho bước 5. Nếu cần duyệt, trạng thái là `waiting_approval`, bốn tệp đã có trong workspace. Lỗi lập kế hoạch chuyển run sang `failed` hoặc `budget_exceeded`.
- Khi chờ duyệt, `GET /runs/{id}` trả thêm `pending_gate="plan"` và `payload_hash` (SHA-256, 64 ký tự hex thường của các byte trong `plan.md`). Xem tệp và đối chiếu mã băm trước khi duyệt.
- `POST /runs/{id}/approve` nhận `{"gate":"plan","decision":"approved","payload_hash":"<hash>"}` hoặc `decision="rejected"`. Trả 200 với `run_id` và trạng thái `queued` hoặc `cancelled`. Trả 404 nếu không có run, 409 nếu sai phiên bản hoặc không còn chờ duyệt, 422 nếu sai cấu trúc. S2 chỉ mở cổng plan, chưa thực thi bước 5–7.

| Method | Đường dẫn | Mục đích |
|---|---|---|
| GET | `/health` | Kiểm tra sống, phiên bản, model khả dụng |
| POST | `/runs` | Tạo lần chạy `{prompt, effort?, domain?}` |
| GET | `/runs/{id}` | Trạng thái, các bước, chi phí |
| GET | `/runs/{id}/events` | SSE tiến độ từng bước |
| POST | `/runs/{id}/approve` | Duyệt plan hoặc scope (cổng duyệt) |
| GET | `/runs/{id}/artifacts/{name}` | Lấy `brief.md`, `final.md`, ... |
| GET | `/runs/{id}/verification` | Bảng nhãn nhận định ↔ nguồn |
| GET/POST/PATCH | `/schedules` | Quản lý lịch |
| GET | `/vault/search?q=` | Tìm ghi chú |
| GET | `/usage` | Token và chi phí |

Giao diện sau này chỉ cần: stream tiến độ, cổng duyệt, bảng đối chiếu trích dẫn ↔ nguồn, quản lý lịch. Có token cục bộ đơn giản để tránh tiến trình khác trên máy gọi bừa.

## 13. Nhánh IT (v2)

Luồng: `đọc codebase → ERD + luồng → Rule + ReqTest → cây thư mục → Plan → [mỗi sprint] đọc docs → code → test dữ liệu mock → chạy server → test API`.

| Bước | Artifact | Cổng duyệt người dùng |
|---|---|---|
| Đọc codebase | `codebase_map.md` | |
| ERD + luồng | `erd.md` (Mermaid), `flows.md` | **Có** |
| Rule + ReqTest | `rules.md`, `reqtests.md` | |
| Cây thư mục | `tree.md` | |
| Plan + chia sprint | `plan.md` | **Có** |

- **Giới hạn sprint:** tối đa **5 task** và **8 tệp thay đổi** mỗi sprint.
- Mỗi sprint trên **một nhánh git riêng**.
- Test trên **dữ liệu mock**; khởi chạy server cục bộ; test API bằng `httpx`.
- Cần model mạnh hơn cho sinh code nhiều tệp: có thể dùng model free trên cloud (cần đo).

## 14. Bảo mật và sandbox

- API chỉ bind `127.0.0.1`; không mở cổng ra ngoài.
- API key đọc từ biến môi trường hoặc kho khóa hệ điều hành; **không ghi vào vault hoặc log**.
- Log không chứa nội dung prompt người dùng ở mức mặc định.
- Nhánh IT: chạy code do AI sinh trong **thư mục và venv riêng, mặc định không mạng, có timeout, danh sách lệnh được phép**. Không chạy lệnh hủy hoại (xóa ngoài thư mục dự án, sửa cấu hình hệ thống).
- Dữ liệu người dùng ở máy; trước khi gọi API cloud, hiển thị rõ nội dung sẽ gửi (theo profile).

## 15. Chiến lược test và golden set

**Lớp test:** unit (từng module) → integration (pipeline với `MockProvider`) → golden (đầu-cuối với model thật) → API test.

**Golden case** (`tests/golden/*.yaml`):
```yaml
id: law-eu-001
domain: law_eu
question: "..."
expected_sources:
  - {connector: eurlex, id: "CELEX:...", locator: "Article ..."}
must_not: ["dẫn văn bản đã hết hiệu lực không nêu rõ"]
tags: [adversarial?]
```
Cần **≥ 50 case ở v1**, gồm các case đối kháng: tiền đề sai của người dùng, điều luật không tồn tại, văn bản đã bị thay thế, trích dẫn bịa cài sẵn.

**Chỉ số:** `fabricated_rate` (phải bằng 0), `quote_match_rate`, `label_coverage` (phải 100%), `source_recall@k`, `support_rate` (kiểm mẫu bằng tay).

**Quy trình sửa lỗi:** tái hiện bằng case → viết test thất bại → sửa → test xanh → thêm vào golden. Không sửa mà không có test tái hiện.

## 16. Quy ước cho AI coder (vibe code)

1. **Trước mỗi task:** đọc `INDEX` ở trên, mục sprint hiện tại trong `plan.md`, và đúng các section của `core-docs.md` liên quan. Không đọc cả repo.
2. **Không đổi** schema, API, artifact format khi chưa cập nhật `core-docs.md` và ghi §18.
3. **Không giả định API ngoài.** Mọi connector phải có kết quả spike trong `docs/spikes/`. Chưa chắc thì ghi vào Open Questions, không đoán.
4. Mỗi module có test; **chạy `pytest` trước khi báo xong**. Test pipeline dùng `MockProvider`, không tốn quota.
5. Type hints + pydantic cho dữ liệu vào/ra; dùng `logging`, không `print`.
6. Giữ phụ thuộc nhẹ; mọi dependency mới phải ghi lý do trong PR/commit.
7. Commit nhỏ, message rõ; cập nhật checklist trong `plan.md` và `CHANGELOG.md`.
8. **Không bao giờ** để agent sinh nội dung có nguồn mà không qua Verifier; không tắt kiểm duyệt để "cho chạy được".
9. Không hard-code tên model, giá, endpoint; đặt ở cấu hình.
10. Phát hiện mâu thuẫn trong docs → dừng, báo, không tự chọn.

## 17. Ghi chú giao diện (hoãn bàn)

Hướng đã nêu: app local, nền kem, bố cục lấy cảm hứng từ giao diện của Google (LLM) và Antigravity, phong cách gọn, tránh "AI slop". Công nghệ khung: dự kiến Tauri (hoặc web local) ở v2. **v1 chỉ cần CLI + API ổn định**; giao diện thiết kế sau trên cùng API ở §12.

## 18. Sổ quyết định (ADR)

| ID | Quyết định | Lý do | Trạng thái |
|---|---|---|---|
| ADR-01 | Bắt đầu 100% Python; Rust khi đo được nhu cầu | Giảm độ phức tạp; lặp nhanh | Chốt |
| ADR-02 | Artifact là markdown; trạng thái trong SQLite | Dừng/chạy tiếp, người đọc được, git theo dõi được | Chốt |
| ADR-03 | Kiểm duyệt tầng 1–2 bằng code | Không phụ thuộc model nhỏ | Chốt |
| ADR-04 | SQLite + FTS5, embedding là tùy chọn | Tiết kiệm RAM | Chốt |
| ADR-05 | Connector HTTP trực tiếp; MCP adapter để v2 | Ít phụ thuộc | Chốt |
| ADR-06 | v1 chỉ luật VN–EU; IT ở v2 | Tập trung | **Giả định A1, chờ xác nhận** |
| ADR-07 | API cục bộ tách khỏi UI | Sau này ra bản web dùng lại lõi | Chốt |
| ADR-08 | Giao diện bàn sau | Theo yêu cầu người dùng | Chốt |
| [ADR-09](decisions/ADR-09-sprint-0.md) | Chọn model thử nghiệm cục bộ và nguồn v1, giữ ngưỡng quote match 95 | Bốn spike S0 và phép thử sai số, phủ định | Chốt phạm vi S0 |
| ADR-10 | S2 chạy với MockProvider khi bật rõ ràng, low tạo plan bằng code, high duyệt đúng phiên bản sau bước 4 | Giữ hành vi tạo run rỗng của S1, đủ bốn artifact, tránh duyệt nhầm hoặc duyệt lặp | Chốt S2 |

# Activity Diagrams & State Machines — AgentForge Research

> Căn cứ từ [brief.md](../brief.md) §6–§7 và [core-docs.md](../core-docs.md) §4–§6, §8–§11, §14.
> Mọi sơ đồ đều thiết kế cho **máy 8GB RAM (chạy tuần tự, 1 model local tại một thời điểm)** và bảo toàn bất biến **0 nguồn bịa lọt ra đầu ra, 100% nhận định có nhãn**.

---

## 1. Vòng đời trạng thái của một Run (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : "POST /runs hoac Scheduler trigger"
    QUEUED --> RUNNING : "Cap slot tu Single-Run Queue"
    QUEUED --> CANCELLED : "Nguoi dung huy khi cho"

    RUNNING --> WAITING_APPROVAL : "Gate scope | plan (effort high) | cloud_egress"
    WAITING_APPROVAL --> RUNNING : "POST /runs/{id}/approve (approved)"
    WAITING_APPROVAL --> CANCELLED : "POST /runs/{id}/approve (rejected)"

    RUNNING --> REVISING : "Buoc 7 phat hien loi sua duoc & revision < max_revisions"
    REVISING --> RUNNING : "Quay lai buoc 6 kem danh sach loi"

    RUNNING --> COMPLETED : "Buoc 7 dat (0 UNSUPPORTED, 0 UNVERIFIED, 0 vi pham rule)"
    RUNNING --> COMPLETED_WITH_WARNINGS : "Buoc 7 xong nhung con nhan UNVERIFIED/UNSUPPORTED/vi pham"
    RUNNING --> BUDGET_EXCEEDED : "Vuot max_calls hoac max_cost_usd"
    RUNNING --> FAILED : "Loi he thong / het fallback / crash khong phuc hoi"
    RUNNING --> CANCELLED : "Nguoi dung huy"

    COMPLETED --> [*]
    COMPLETED_WITH_WARNINGS --> [*]
    BUDGET_EXCEEDED --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
```

**Lưu ý vận hành:**
- Khi app crash hoặc restart giữa `RUNNING`, các run có bước đã ghi artifact hợp lệ có thể **resume từ bước tiếp theo** (bước dở dang đánh dấu `failed` và chạy lại từ đầu bước đó).
- `COMPLETED_WITH_WARNINGS` vẫn là trạng thái giao kết quả hợp lệ (theo NP-3 và `core-docs.md` §4.6): không giấu cảnh báo, không giả vờ chắc chắn.

---

## 2. Activity Diagram — Pipeline 7 bước (End-to-End)

```mermaid
flowchart TD
    Start(["Nhan yeu cau (prompt, effort, domain, profile)"])
    Enqueue["Tao ban ghi runs + workspace vault/runs/id + QUEUED"]
    WaitSlot{"Single-Run Queue: co slot trong?"}
    Hold["Giu o QUEUED (uu tien interactive > scheduled)"]

    S1["Buoc 1: briefer -> brief.md (toi da 3 cau hoi lam ro)"]
    S2["Buoc 2: scoper + Rule Loader (G > L > U) -> scope.md"]
    CheckEffort{"effort == low?"}
    S3["Buoc 3: planner -> plan.md (+ schedule.yaml neu co)"]
    S4["Buoc 4: router (code thuan) + effort.yaml -> run.yaml"]
    AutoPlan["Tao plan.md & run.yaml mac dinh (bo duyet)"]

    NeedPlanGate{"effort == high hoac thay doi du lieu?"}
    WaitPlan["WAITING_APPROVAL (gate: plan) + emit SSE"]
    PlanApproved{"Nguoi dung duyet?"}

    CheckCloud{"Co buoc dung cloud va profile != free-local?"}
    WaitEgress["WAITING_APPROVAL (gate: cloud_egress) + hien thi noi dung gui"]
    EgressApproved{"Nguoi dung dong y?"}

    S5["Buoc 5: context_pack (FTS5 + links depth 1) -> context.md"]
    BudgetCheck{"Con ngan sach (calls & cost_usd)?"}
    BudgetStop(["BUDGET_EXCEEDED: ghi artifact + bao cao"])

    S6["Buoc 6: retriever (qua Connector) + writer -> draft.md, sources.json"]
    S7["Buoc 7: verifier (T1->T2->T3->T4) -> verification.md"]
    NeedRevise{"Co loi sua duoc (UNSUPPORTED/rule) & revision < max_revisions?"}
    IncRev["revision_count += 1; dong goi danh sach loi; REVISING"]

    WriteFinal["Loai FABRICATED -> ghi final.md (atomic write) + disclaimer L-07"]
    HasWarn{"Con UNVERIFIED / UNSUPPORTED / vi pham rule?"}
    DoneClean(["COMPLETED + emit SSE"])
    DoneWarn(["COMPLETED_WITH_WARNINGS + emit SSE"])
    Cancelled(["CANCELLED + giai phong slot"])

    Start --> Enqueue --> WaitSlot
    WaitSlot -->|"Khong"| Hold --> WaitSlot
    WaitSlot -->|"Co"| S1 --> S2 --> CheckEffort

    CheckEffort -->|"Co (low)"| AutoPlan --> CheckCloud
    CheckEffort -->|"Khong (medium/high)"| S3 --> S4 --> NeedPlanGate

    NeedPlanGate -->|"Co"| WaitPlan --> PlanApproved
    PlanApproved -->|"Tu choi"| Cancelled
    PlanApproved -->|"Duyet"| CheckCloud
    NeedPlanGate -->|"Khong"| CheckCloud

    CheckCloud -->|"Co"| WaitEgress --> EgressApproved
    EgressApproved -->|"Tu choi"| Cancelled
    EgressApproved -->|"Duyet"| S5
    CheckCloud -->|"Khong (free-local)"| S5

    S5 --> BudgetCheck
    BudgetCheck -->|"Het"| BudgetStop
    BudgetCheck -->|"Con"| S6 --> S7 --> NeedRevise

    NeedRevise -->|"Co"| IncRev --> BudgetCheck
    NeedRevise -->|"Khong"| WriteFinal --> HasWarn
    HasWarn -->|"Khong"| DoneClean
    HasWarn -->|"Co"| DoneWarn
```

**Checkpoint & Atomic Write cho mỗi bước:**
- Mỗi bước hoàn tất phải ghi artifact theo thứ tự: `ghi file.tmp` → `fsync` → `os.replace(tmp, final)` → `cập nhật bảng artifacts & steps & run_events trong 1 transaction SQLite`.
- Mọi lời gọi model ở bước 1, 2, 3, 6, 7 bắt buộc kiểm tra ngân sách (`max_calls`, `max_cost_usd`) và ghi `model` tạo artifact (G-08).

---

## 3. Activity Diagram — Bộ kiểm duyệt (Verifier, Bước 7)

```mermaid
flowchart TD
    In(["Nhan draft.md, sources.json, scope.md (merged rules)"])
    Parse["Tach tung claim: text, kind (QUOTE|PARAPHRASE|ANALYSIS), source_id, locator"]
    Loop{"Con claim chua kiem?"}

    IsAnalysis{"kind == ANALYSIS?"}
    LabelAnalysis["Giu la ANALYSIS + kiem rule L-05 (tach ro khoi quy dinh)"]

    T1{"Tang 1 (code): nguon ton tai qua Connector/cache?"}
    MarkFab1["Gan nhan FABRICATED, is_dropped=1, ghi log"]

    T2Loc{"Tang 2a (code): locator ton tai trong SourceDoc?"}
    IsQuote{"kind == QUOTE?"}
    QuoteNorm["Chuan hoa NFC, casefold, gop khoang trang, giu dau TV"]
    ExactSub{"Quote la chuoi con cua nguon?"}
    Fuzzy{"rapidfuzz partial_ratio >= 95?"}
    MarkVerQuote["Gan nhan VERIFIED_QUOTE (ghi chu khop gan dung neu fuzzy)"]
    MarkFab2["Gan nhan FABRICATED, is_dropped=1, ghi log"]
    MarkUnver["Gan nhan UNVERIFIED + canh bao thieu/sai locator"]

    CheckEffortT3{"Cau hinh tang 3 (theo effort)?"}
    T3LLM["Tang 3 (LLM): nguon co ung ho nhan dinh?"]
    T3Pass{"Model ket luan ung ho?"}
    MarkVerSrc["Gan nhan VERIFIED_SOURCE"]
    MarkUnsup["Gan nhan UNSUPPORTED + uu tien dua vao revise"]
    SkipT3["Bo tang 3 (low/ngoai mau 30%): gan UNVERIFIED (canh bao nhe)"]

    T4["Tang 4 (code + rule check): doi chieu tung rule G/L/U trong scope.md"]
    CheckMeta["Kiem L-02 (hieu luc tai date_cutoff), L-04 (ngon ngu/ban dich EU), L-07 (disclaimer)"]
    SaveClaim["Luu ban ghi claims (co revision, label, match_score, is_dropped)"]
    BuildReport["Sinh verification.md (bang claim <-> nguon, thong ke theo nhan, rule ID vi pham)"]
    End(["Tra ve ket qua cho Engine (revise hoac xuat final.md)"])

    In --> Parse --> Loop
    Loop -->|"Co"| IsAnalysis
    IsAnalysis -->|"Co"| LabelAnalysis --> T4
    IsAnalysis -->|"Khong"| T1

    T1 -->|"Khong"| MarkFab1 --> SaveClaim --> Loop
    T1 -->|"Co"| T2Loc

    T2Loc -->|"Khong"| MarkUnver --> T4
    T2Loc -->|"Co"| IsQuote

    IsQuote -->|"Co"| QuoteNorm --> ExactSub
    ExactSub -->|"Co"| MarkVerQuote --> T4
    ExactSub -->|"Khong"| Fuzzy
    Fuzzy -->|"Co"| MarkVerQuote
    Fuzzy -->|"Khong"| MarkFab2 --> SaveClaim

    IsQuote -->|"Khong (PARAPHRASE)"| CheckEffortT3
    CheckEffortT3 -->|"Bo qua"| SkipT3 --> T4
    CheckEffortT3 -->|"Kiem"| T3LLM --> T3Pass
    T3Pass -->|"Co"| MarkVerSrc --> T4
    T3Pass -->|"Khong"| MarkUnsup --> T4

    T4 --> CheckMeta --> SaveClaim
    Loop -->|"Het"| BuildReport --> End
```

> [!WARNING]
> **Nguyên tắc bất biến (core-docs.md §6.2 & §16.8):**
> - **Không được tắt** tầng 1 và tầng 2 dù ở `effort: low`.
> - Nếu `kind == QUOTE` thất bại ở fuzzy match **nhưng** locator vẫn tồn tại trong văn bản gốc, cần ghi rõ ghi chú `quote_mismatch_with_valid_locator` để người kiểm tra phân biệt giữa bịa nguồn và trích sai ký tự (mặc định vẫn chặn không cho lọt `final.md` dưới nhãn `FABRICATED` nếu sai nội dung).
> - Tầng 3 là LLM nên chỉ mang tính gắn nhãn hỗ trợ (`UNSUPPORTED` / `VERIFIED_SOURCE`), không coi là bằng chứng tuyệt đối.

---

## 4. Activity Diagram — Vault Indexing & Dựng Context Pack (Bước 5)

```mermaid
flowchart TD
    Start(["Bat dau buoc 5 (query tu brief/scope/plan, budget 4k/8k)"])
    Scan["Quet thay doi trong vault/notes/*.md (mtime + sha256)"]
    HashChanged{"content_hash doi so voi DB?"}
    Reuse["Dung lai l0/l1 cu (0 LLM call)"]
    Summarize["Cap nhat l0/l1 (fast tier) + cap nhat vault_notes, links, FTS5"]
    RebuildIdx["Tai sinh vault/INDEX.md"]

    Search["Truy van SQLite FTS5 (BM25, giu dau TV) -> Top-N ung vien"]
    Expand["Mo rong lang gieng do sau 1 theo vault_note_links"]
    Rank["Sap xep do uu tien ung vien"]

    PackL0["Nap L0 cho tat ca ung vien vao context pack"]
    PackL1["Nap L1 cho top-k ung vien trong phan ngan sach con lai"]
    NeedL2{"Buoc hien tai yeu cau L2?"}
    PackL2["Nap L2 cho ghi chu quan trong nhat neu con budget"]
    Trim["Cat theo uoc luong token (len/4) <= 4k (fast) hoac 8k (smart)"]

    WriteCtx["Ghi context.md + luu run_context_notes (IDs, level, rank)"]
    End(["Chuyen sang buoc 6"])

    Start --> Scan --> HashChanged
    HashChanged -->|"Khong"| Reuse --> Search
    HashChanged -->|"Co"| Summarize --> RebuildIdx --> Search
    Search --> Expand --> Rank --> PackL0 --> PackL1 --> NeedL2
    NeedL2 -->|"Co"| PackL2 --> Trim
    NeedL2 -->|"Khong"| Trim
    Trim --> WriteCtx --> End
```

---

## 5. Activity Diagram — Scheduler & Chạy bù (Catch-up)

```mermaid
flowchart TD
    Boot(["App / FastAPI khoi dong"])
    LoadYAML["Doc vault/profile/schedules/*.yaml, dong bo bang schedules"]
    Loop{"Duyet tung schedule enabled == 1"}
    CheckMissed{"next_run < now?"}
    CheckAge{"(now - next_run) <= max_age_hours?"}
    MarkExpired["Ghi schedule_runs status=skipped_expired, tinh next_run moi"]
    CheckUnique{"DB da co schedule_runs cho (schedule_id, due)?"}
    SkipDup["Bo qua (chong chay bu trung)"]
    QueueCatchUp["Tao schedule_runs (is_catch_up=1, queued) -> day vao Single-Run Queue"]
    RegisterCron["Dang ky cron job trong APScheduler cho moc tiep theo"]

    Fire(["Den gio cron hoac chay bu duoc cap slot"])
    CheckBudget{"Con ngan sach rieng cua schedule?"}
    SkipBudget["Ghi skipped_budget + thong bao nguoi dung"]
    RunLow["Chay pipeline daily_digest (effort=low, T1+T2 bat buoc, T3 bo)"]
    FilterDup["Loc nguon qua sent_items (PRIMARY KEY schedule_id, source_id)"]
    HasNew{"Co nguon moi chua gui?"}
    InsertSent["INSERT OR IGNORE vao sent_items + cap nhat schedule_runs=done"]
    Notify["Gui thong bao in_app / os_notification (ghi ro neu da chay bu)"]
    NoNew["Ghi done (0 bai moi, khong gui rac)"]

    Boot --> LoadYAML --> Loop
    Loop -->|"Con"| CheckMissed
    CheckMissed -->|"Khong"| RegisterCron --> Loop
    CheckMissed -->|"Co"| CheckAge
    CheckAge -->|"Qua han"| MarkExpired --> RegisterCron
    CheckAge -->|"Trong han"| CheckUnique
    CheckUnique -->|"Da co"| SkipDup --> RegisterCron
    CheckUnique -->|"Chua co"| QueueCatchUp --> RegisterCron
    Loop -->|"Het"| Idle(["Cho su kien cron / slot catch-up"])
    Idle -.->|"Den gio / duoc cap slot"| Fire
    QueueCatchUp -.->|"Cap slot tu Queue"| Fire

    Fire --> CheckBudget
    CheckBudget -->|"Khong"| SkipBudget
    CheckBudget -->|"Co"| RunLow --> FilterDup --> HasNew
    HasNew -->|"Co"| InsertSent --> Notify
    HasNew -->|"Khong"| NoNew
```

---

## 6. Sequence Diagram — Phục hồi lỗi & An toàn RAM 8GB (Provider Fallback)

```mermaid
sequenceDiagram
    autonumber
    participant Eng as Pipeline Engine
    participant Guard as Single-Run Queue & RAM Guard
    participant Router as Model Router
    participant Ollama as Ollama (Local)
    participant Cloud as Cloud API (Free/Paid)
    participant Conn as Connector + Cache
    participant DB as SQLite (WAL)

    Eng->>Guard: Yeu cau slot thuc thi (interactive/scheduled)
    Guard-->>Eng: Cap slot (dam bao 1 tac vu tai 1 thoi diem)

    Eng->>Conn: fetch(source_ref)
    Conn->>DB: Kiem cache theo (connector, external_id, content_hash)
    alt Cache hit & con han hieu luc
        DB-->>Conn: Cache path
        Conn-->>Eng: SourceDoc (tu disk, 0 network)
    else Cache miss hoac can kiem moi
        Conn->>Conn: HTTP GET (timeout + retry backoff)
        alt Nguon ngoai loi (429/5xx/mat mang)
            Conn-->>Eng: Dung cache cu (gan canh bao stale) hoac bao khong tim thay (G-02)
        else Thanh cong
            Conn->>DB: Luu SourceDoc + SHA-256 vao sources & vault/sources/
            Conn-->>Eng: SourceDoc moi
        end
    end

    Eng->>Router: goi step theo tier (fast/smart) va profile
    Router->>Router: Kiem tra max_calls & max_cost_usd
    alt Profile == free-local
        Router->>Ollama: Request (chi 1 model local dang nap)
        alt Ollama loi / model chua tai / OOM timeout
            Router-->>Eng: Loi than thien (khong tu y chuyen cloud - tuan thu G-07!)
        else Thanh cong
            Ollama-->>Router: Response + token usage
            Router->>DB: Ghi usage (is_cloud=0)
            Router-->>Eng: Response
        end
    else Profile in (free, hybrid, paid)
        Router->>Ollama: Thu model uu tien trong FallbackChain
        alt Loi / qua timeout
            Router->>Cloud: Fallback (da qua cong cloud_egress)
            Cloud-->>Router: Response + usage
            Router->>DB: Ghi usage (is_cloud=1)
        end
        Router-->>Eng: Response
    end
```

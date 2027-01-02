# PLAN FE — AgentForge Research (Frontend Execution Plan)

> **Phiên bản:** 1.0 · **Ngày:** 2026-12-29 · **Nhánh:** `frontend(design)`
> **Tài liệu thiết kế gốc:** [design.md](design.md) · **Backend contract:** [core-docs.md §12](core-docs.md#12-api-cục-bộ-fastapi-127001) · **Kế hoạch backend:** [plan.md](plan.md).
> **Nguyên tắc chia việc:** Giữ đúng kỷ luật repo — mỗi sprint **≤ 5 task** và **≤ 8 tệp thay đổi**, test trước khi chốt, không đụng chạm/tắt cơ chế kiểm duyệt của backend.
> **Quy tắc cô lập nhánh ([AGENTS.md](../AGENTS.md)):** Trên nhánh `frontend(design)` **CHỈ** sửa `frontend/`, `docs/design.md`, `docs/planFE.md`. **KHÔNG** sửa `src/`, `config/`, `tests/`, `docs/plan.md`, `docs/core-docs.md`, `CHANGELOG.md` hay bất kỳ tệp nào thuộc sprint backend đang chạy trên `main`.

---

## 0. Kiến trúc & Stack đề xuất

| Lớp | Lựa chọn | Lý do (ràng buộc 8GB RAM & v2 Tauri-ready) |
|---|---|---|
| Build / Framework | **Vite + React 18/19 + TypeScript** | Nhẹ, HMR nhanh, xuất static bundle gọn để **bọc Tauri ở v2** mà không viết lại |
| Styling | **Tailwind CSS + CSS Custom Properties** (`--af-*`) | Đổi 4 mùa sáng + Dark Reading chỉ bằng đổi class trên root, zero runtime CSS-in-JS |
| State & Data | **TanStack Query** (hoặc lightweight fetch hook) + React Context | Tự quản lý cache, polling fallback, invalidation khi duyệt `plan` |
| Icons | **Lucide React** (tree-shaken, nét mảnh `1.5px`) | Đồng nhất phong cách editorial, không kéo bộ icon nặng |
| Markdown & Sanitize | `react-markdown` + `remark-gfm` + `rehype-sanitize` | Render an toàn `final.md`, `brief.md`, `scope.md`, `plan.md` |
| Lazy modules | `mermaid` (chỉ IT branch), export `.docx`/`.xlsx` (dynamic `import()`) | Giữ bundle khởi động nhẹ (< 250KB gzip) |
| Test | **Vitest** + **Testing Library** (+ **Playwright** cho luồng chính) | Kiểm thử adapter live/mock, quote highlight tiếng Việt, gate `409 Conflict` |

### Cấu trúc thư mục dự kiến (`frontend/`)

```text
frontend/
├── index.html
├── package.json
├── vite.config.ts            # Proxy /api -> http://127.0.0.1:8000
├── src/
│   ├── styles/               # tokens.css (4 mùa + dark), buttons.css (unslopped kit)
│   ├── api/                  # types.ts, client.ts (live S2), mockAdapter.ts (S3–S7)
│   ├── components/
│   │   ├── ui/               # Button, SegmentedControl, UnderlineTabs, StatusDot, Drawer
│   │   ├── atmosphere/       # SeasonalCanvas (Xuân/Hạ/Thu/Đông, <= 20 hạt)
│   │   └── layout/           # AppShell (3 vùng thu gọn), TopBar, DisclaimerBar
│   ├── features/
│   │   ├── workspace/        # Composer, ScopeForm, PipelineStepper, RetrievalLog, Reader
│   │   ├── approval/         # PlanGate (payload_hash), InlineComments
│   │   ├── verification/     # VerificationTable, CitationChip, SourceSplitView
│   │   ├── comparison/       # ExtractionTable (custom columns), ExportMenu
│   │   ├── vault/            # VaultBrowser (L0/L1/L2), RuleManager (G/L/U)
│   │   ├── schedules/        # ScheduleList, CatchUpBadge, UsagePanel
│   │   └── it-branch/        # MermaidViewer, DiffWalkthrough (v2 IT)
│   └── main.tsx
└── tests/                    # unit + integration tests
```

---

## 1. Cách làm việc mỗi sprint FE

```text
1. Đọc đúng mục FE-N trong planFE.md + mục tương ứng trong design.md
2. Xây dựng module (<= 5 task, <= 8 tệp)
3. Chạy unit/component test với Vitest (cả chế độ mock lẫn live S2 contract)
4. Kiểm thử thủ công trên Vite dev server + Uvicorn S2 (AGENTFORGE_PROVIDER=mock)
5. Chụp kiểm tra: 4 mùa, nút unslopped, dấu tiếng Việt, thu gọn panel, reduced-motion
6. Tick checklist trong planFE.md (không sửa CHANGELOG.md trên nhánh frontend(design) để tránh conflict khi merge)
```

**Định nghĩa "Xong" (DoD):** `npm run build` sạch cảnh báo TypeScript, test xanh, không thêm dependency nặng ngoài bảng trên, **tuyên bố miễn trừ L-07** và **5 nhãn xác minh** hiển thị đúng đặc tả, kiểm thử cả 4 mùa sáng và chế độ tắt animation.

---

## 2. Lộ trình từng Sprint Frontend (FE-0 → FE-9)

### FE-0 — Khởi tạo, Tokens 4 mùa & Unslopped Primitive Kit
- [x] **FE-0.1** Tạo project `frontend/` (Vite + React + TS + Tailwind), cấu hình proxy tới `http://127.0.0.1:8000` và script `lint`, `test`, `build`.
- [x] **FE-0.2** Định nghĩa `tokens.css` cho 4 mùa sáng (**Xuân** mặc định, **Hạ**, **Thu**, **Đông**) + **Dark Reading**, cùng typography serif/sans/mono chuẩn dấu tiếng Việt.
- [x] **FE-0.3** Xây primitive kit unslopped: `Button` (`primary` / `secondary` / `ghost` / `danger-quiet`), `SegmentedControl` (thumb trượt), `UnderlineTabs`, `StatusDot` (5 nhãn xác minh), `Kbd`.
- [x] **FE-0.4** Xây `SeasonalCanvas` siêu nhẹ (≤ 20 hạt, nằm dưới thẻ mờ, `document.hidden` pause, `prefers-reduced-motion` auto-off, nút bật/tắt).
- [x] **FE-0.5** Unit test cho theme switcher, reduced-motion fallback và keyboard focus states.

**Acceptance:** Chuyển 4 mùa mượt trên nền kem sáng; nút đúng tỷ lệ `32px / 7px`; bật `reduced-motion` thì canvas dừng vẽ hoàn toàn.

### FE-1 — AppShell 3 cột thu gọn, Kết nối API S2 & Lịch sử chạy
- [x] **FE-1.1** Dựng `AppShell` 3 vùng thu gọn độc lập (phím tắt `[` / `]`), responsive sheet dưới `1024px`.
- [x] **FE-1.2** Dựng `TopBar` (mùa, profile/model/RAM badge, toggle animation & sáng/tối) + `DisclaimerBar` luôn hiện cạnh vùng đầu ra (L-07).
- [x] **FE-1.3** Xây `api/client.ts` (Bearer token giữ trong `sessionStorage`/memory, không log token) kết nối **live S2**: `GET /health`, `POST /runs`, `GET /runs/{id}`, `POST /runs/{id}/approve`.
- [x] **FE-1.4** Xây `api/mockAdapter.ts` cho các endpoint S3–S7 theo đúng schema `core-docs.md` (§4, §6, §12) + công tắc `live / mock` rõ ràng trên UI.
- [x] **FE-1.5** Xây sidebar **Lịch sử lần chạy** (tìm kiếm, lọc domain/effort/status, gắn sao `starred`, lưu mock local cho tới khi backend có `GET /runs`).

**Acceptance:** Kết nối thật vào Uvicorn S2 (`AGENTFORGE_PROVIDER=mock`), nhập token local, thấy trạng thái `GET /health`, tạo run và đọc lại bằng `GET /runs/{id}`.

### FE-2 — Composer, Form Scope, Checkboxes Nguồn & Tiến độ 7 bước
- [ ] **FE-2.1** Composer yêu cầu nghiên cứu (`prompt`, `domain`, segmented `effort: low/medium/high`, phím tắt `⌘↵`) kèm mô tả động đường tắt theo `effort.yaml`.
- [ ] **FE-2.2** Form chốt `scope.md` có cấu trúc (`output_type`, `length`, `language`, `citation_style`, `date_cutoff`, `jurisdictions`) + xem trước các rule `G/L/U` sẽ áp dụng.
- [ ] **FE-2.3** Danh sách nguồn có checkbox bật/tắt (ánh xạ `allowed_sources` trong `scope.md`), hiện rõ trạng thái connector từ ADR-09 (`local_files` chính, `eurlex` GO-có-ĐK, `scholar`/`vbpl` tạm hoãn).
- [ ] **FE-2.4** `PipelineStepper` 7 bước + `RetrievalLog` drawer ("đã tìm gì, tài liệu đã mở, tài liệu chưa mở / từ khóa chưa thử") tiêu thụ SSE stream (mock adapter cho tới khi backend xong S5).
- [ ] **FE-2.5** Component test kiểm tra ràng buộc `low` (bỏ planner), `high` (báo sẽ dừng duyệt), và đồng bộ checkbox ↔ payload scope.

**Acceptance:** Tạo run được từ Composer lẫn Form Scope; stepper chuyển trạng thái mượt từ SSE mock; retrieval log phân biệt rõ đã mở / chưa mở.

### FE-3 — Cổng duyệt Plan/Scope/Draft & Bình luận Inline
- [ ] **FE-3.1** Màn `PlanGate` kết nối **live S2**: hiển thị `plan.md` dạng bảng, `payload_hash` SHA-256 rút gọn (copy full), nút **Duyệt kế hoạch** / **Từ chối**.
- [ ] **FE-3.2** Xử lý lỗi API chuẩn xác: `401` (nhắc nhập lại token), `404`, `409 Conflict` (cảnh báo `plan.md` đã đổi phiên bản, yêu cầu tải lại), `422`.
- [ ] **FE-3.3** Bộ chọn xem artifact trong Right Inspector (`brief.md`, `scope.md`, `plan.md`, `run.yaml`, `draft.md`, `context.md`) với Markdown/YAML sạch.
- [ ] **FE-3.4** Cơ chế **bình luận inline** kiểu Antigravity: chọn đoạn trong artifact → gắn comment → gom thành 1 đợt review để gửi vòng revise (mock adapter chờ backend `[EXT]`).
- [ ] **FE-3.5** Integration test xác nhận luồng tạo run `high` trên Uvicorn S2 → `waiting_approval` → duyệt đúng hash → `queued`; gửi sai hash → hiện thông báo `409`.

**Acceptance:** Chạy trọn cổng duyệt thật của Sprint 2 và kiểm soát đầy đủ case `409 Conflict`.

### FE-4 — Output Reader, Trích dẫn Inline, Split-View & Kiểm duyệt 5 nhãn
- [ ] **FE-4.1** `OutputReader` cho `final.md`: phân biệt rõ `QUOTE` (serif blockquote + nhãn dịch L-04), `PARAPHRASE`, `ANALYSIS` (L-05), và khối cảnh báo `UNVERIFIED`.
- [ ] **FE-4.2** `CitationChip` inline: **hover** hiện popover đoạn nguyên văn + điểm `quote_match` + huy hiệu hiệu lực/ngày áp dụng (L-02/L-03); **click** mở đúng vị trí trong Split-View Source Reader.
- [ ] **FE-4.3** `SourceSplitView` đọc văn bản nguồn song song với `draft.md` / `final.md`, tô sáng đúng đoạn khớp và hiển thị trạng thái hiệu lực tại `date_cutoff`.
- [ ] **FE-4.4** Màn `VerificationTable` (`verification.md`): 4 KPI strip (`bịa lọt đầu ra = 0`, `độ phủ nhãn`, `quote match`, `đã loại bỏ`), underline tabs lọc 5 nhãn; `FABRICATED` gạch ngang ở mục riêng.
- [ ] **FE-4.5** Test hiển thị đúng Unicode tiếng Việt, giữ dấu trong highlight và bảo đảm `FABRICATED` không bao giờ render trong `OutputReader`.

**Acceptance:** Mọi nhận định trong `final.md` có nhãn và bấm mở được đoạn gốc; `FABRICATED` chỉ xuất hiện ở bảng kiểm duyệt.

### FE-5 — Bảng trích xuất so sánh & Xuất tài liệu
- [ ] **FE-5.1** `ExtractionTable` (cho `law_compare`): cột tùy chỉnh (điều khoản, phạm vi, chế tài, hiệu lực, ngoại lệ), thêm/xóa/sắp xếp cột, lưu mẫu cột dùng lại (`localStorage`).
- [ ] **FE-5.2** Click ô trong bảng so sánh mở trực tiếp đoạn trích nguồn + nhãn hiệu lực trong Right Inspector.
- [ ] **FE-5.3** `ExportMenu` giữ nguyên trích dẫn & tuyên bố L-07: xuất **Markdown** (footnotes), **BibTeX**, **RIS**, bảng so sánh ra **CSV / Excel** (dynamic import).
- [ ] **FE-5.4** Xuất bản nháp **Word (`.docx`)** kèm mục Tài liệu tham khảo & bảng chú thích kiểm chứng (dynamic import để không phình bundle).
- [ ] **FE-5.5** Unit test bộ format BibTeX, RIS, Markdown footnotes (UTF-8 tiếng Việt chuẩn) và CSV escaping.

**Acceptance:** Xuất được cả 4 định dạng từ một run so sánh VN–EU; mở file trên Word/Excel không lỗi font tiếng Việt và còn nguyên tuyên bố L-07.

### FE-6 — Kho tri thức Vault, Quy tắc G/L/U & Cảnh báo Cloud Egress
- [ ] **FE-6.1** `VaultBrowser`: tìm kiếm FTS5 (`GET /vault/search`), xem danh sách ghi chú, chuyển nhanh cấp `L0` / `L1` / `L2`, xem backlinks `[[...]]` và token đã dùng ở `context.md`.
- [ ] **FE-6.2** `RuleManager`: xem chỉ đọc rule bắt buộc `G-01..G-08` và `L-01..L-08`; sửa `style.md` (`U-*`); hiển thị danh sách vi phạm theo ID từ `verification.md`.
- [ ] **FE-6.3** `CloudEgressModal` (G-07, NP-6): tự động chặn và hỏi xác nhận khi người dùng chuyển từ `free-local` sang profile gọi cloud, **liệt kê rõ phần dữ liệu sẽ gửi ra ngoài**.
- [ ] **FE-6.4** Test luồng chặn `cloud_egress` và validation không cho sửa ID `G`/`L` trong form `style.md`.

**Acceptance:** Tìm được ghi chú tiếng Việt có dấu, chuyển xem L0/L1/L2 rõ ràng, và không thể âm thầm gửi dữ liệu ra cloud khi chưa qua màn xác nhận.

### FE-7 — Lịch tự động, Usage/Quota & Dark Reading Mode
- [ ] **FE-7.1** Màn `Schedules`: danh sách lịch YAML (`daily_digest`, cron, timezone, budget riêng), bật/tắt, nhãn `đã chạy bù` / `bỏ qua`, số mục chống trùng (`sent_items`), ghi chú cố định **"Chỉ chạy khi máy bật"**.
- [ ] **FE-7.2** Form tạo/sửa lịch cơ bản (khớp schema §10: `topic_ref`, `effort`, `max_calls`, `max_cost_usd`, `catch_up.max_age_hours`).
- [ ] **FE-7.3** `UsagePanel`: biểu đồ/thanh mảnh lượt gọi, token, chi phí, quota và RAM ước tính (`x / 6.0 GB`).
- [ ] **FE-7.4** Hoàn thiện **Dark Reading Mode** (bảo đảm cả 5 nhãn dot-badge đạt tương phản AA ≥ 4.5:1 trên nền tối).

**Acceptance:** Mô phỏng chạy bù 1 lần và trạng thái chống gửi trùng rõ ràng; Dark Reading Mode đọc dịu mắt, không lỗi tương phản.

### FE-8 — Nhánh IT (v2, sau khi mở nhánh IT backend)
- [ ] **FE-8.1** `MermaidViewer` (dynamic `import('mermaid')`) cho `erd.md` và `flows.md`, hỗ trợ zoom/pan nhẹ + cổng duyệt & bình luận inline (§13).
- [ ] **FE-8.2** `DiffWalkthrough`: xem diff theo sprint, bình luận từng dòng, tóm tắt kết quả `pytest` và kiểm thử API `httpx` (chỉ đọc, không chặn luồng).
- [ ] **FE-8.3** Test lazy-load xác nhận `mermaid` không nằm trong main bundle của nhánh luật.

**Acceptance:** Xem và duyệt được ERD/luồng Mermaid ở nhánh IT mà không làm tăng dung lượng bundle ban đầu của nhánh nghiên cứu luật.

### FE-9 — Kiểm định cuối, Tối ưu RAM & Đánh giá bọc Tauri
- [ ] **FE-9.1** Kiểm tra hiệu năng thực tế trên máy **8GB RAM** mở đồng thời cùng Ollama (`qwen3:1.7b`), xác nhận tổng RAM ≤ 6GB.
- [ ] **FE-9.2** Audit bundle size (main JS gzip < 250KB), A11y (keyboard nav, focus-visible, `prefers-reduced-motion`), kiểm thử Playwright luồng tạo run → duyệt → kiểm duyệt → export.
- [ ] **FE-9.3** Chạy kiểm tra tương thích với backend thật khi S3–S7 hoàn tất (chuyển từng adapter từ `mock` sang `live`).
- [ ] **FE-9.4** Đánh giá phương án đóng gói **Tauri** (desktop local app) hoặc giữ web local + launcher Python.

---

## 3. Phụ thuộc Backend cần chốt thêm (không tự đoán API)

Trước khi chuyển từng feature FE từ `mock` sang `live`, cần đồng bộ vào `core-docs.md §12 & §18`:

1. `GET /runs` — phân trang, lọc (`domain`, `effort`, `status`, `starred`), tìm kiếm.
2. `PATCH /runs/{id}` (hoặc bảng `[EXT]`) — gắn sao `starred`, lưu review comments inline.
3. `POST /runs/{id}/approve` — mở rộng `gate` hỗ trợ `"scope"`, `"draft"`, `"cloud_egress"` và `comments[]` cho vòng revise.
4. `GET /runs/{id}/events` (S5) — chốt schema sự kiện SSE (`step_started`, `step_done`, `retrieval_log`, `verification_summary`, `error`).
5. `GET /runs/{id}/sources/{source_id}` (hoặc kèm trong `verification`) — trả đoạn văn bản nguồn, locator bounds và trạng thái hiệu lực để Split-View highlight chính xác.
6. `GET/PUT /rules/style` + `GET /rules/mandatory` — đọc G/L (read-only) và cập nhật `vault/profile/style.md`.
7. `GET /health` — tùy chọn trả thêm RAM tiến trình Python và model Ollama đang nạp.

---

## 4. Rủi ro & Biện pháp giảm thiểu

| Rủi ro | Mức độ | Biện pháp |
|---|---|---|
| Canvas animation làm tốn CPU/pin khi chạy cùng Ollama CPU | Trung bình | Giới hạn ≤ 20 hạt, `document.hidden` pause, mặc định tắt khi `prefers-reduced-motion` |
| Backend S3–S7 đổi schema khi làm FE song song | Cao | Tách `api/types.ts` + `mockAdapter.ts`; kiểm tra schema runtime khi chuyển sang `live` |
| Bundle phình to do Mermaid / `.docx` / `.xlsx` | Trung bình | Dynamic `import()` theo route; đo `vite build` ở mỗi sprint |
| Hiển thị nhầm hoặc sót `FABRICATED` trong `final.md` | Cao | Lọc cứng phía backend (bắt buộc) + defense-in-depth ở `OutputReader` + test tự động ở FE-4.5 |
| Lộ `AGENTFORGE_TOKEN` hoặc API key cloud trên client | Cao | Chỉ giữ local token trong `sessionStorage`/memory, không bao giờ nhận API key cloud từ browser |

---

## 5. Nhật ký thay đổi frontend

- **2027-01-02 · FE-1** — Hoàn thành 5 task trong 8 tệp. Trang chính có ba vùng, lưu trạng thái hai bên và chuyển sang bảng trượt dưới 1024 px. Trang mẫu FE-0 ở `/components`. Thanh trên giữ công tắc Live/Mock, mùa, chế độ đọc, hiệu ứng và L-07. Hồ sơ và mô hình lấy từ lần chạy. Dấu “—” chỉ thông tin chưa có, gồm RAM trên S2.
  - Live dùng bốn route S2 qua proxy. Token mặc định ở bộ nhớ, chỉ lưu trong `sessionStorage` khi chọn ghi nhớ. Kiểm tra SHA-256 trên byte gốc của `plan.md` do người dùng chọn trước khi duyệt. Lịch sử và sao lưu riêng theo chế độ trên trình duyệt, không lưu câu hỏi hay token vào `localStorage`.
  - Mock dùng dữ liệu cục bộ cho tệp, kiểm duyệt, tiến độ, tìm kiếm kho, lịch và chi phí. Các chức năng S3–S7 chờ backend công bố đầy đủ định dạng phản hồi. Giữ nguyên contract và các phụ thuộc ở §3.
  - Lint, TypeScript và build đạt. Vitest đạt 23/23, pytest đạt 30/30. Chromium kiểm tra hai ngôn ngữ, bốn mùa, Dark Reading, giảm chuyển động, phím tắt, lịch sử và bố cục 320–1350 px. Uvicorn với MockProvider trả 200 khi kiểm tra dịch vụ, 401 khi sai token, 202 khi tạo, 200 khi đọc và duyệt. Giao diện chặn tệp sai phiên bản.

- **2027-01-02 · FE-0** — Hoàn thành 5 task trên nền dự án Vite có sẵn. Trang mẫu cho phép đổi bốn mùa và Dark Reading, thử bộ điều khiển bằng bàn phím và xem năm nhãn xác minh. Dùng Cambria cho tiêu đề vì Georgia hiển thị lệch dấu tiếng Việt trên Windows. Hiệu ứng mặc định tắt, tối đa 20 hạt. Các nút trên trang mẫu chỉ minh họa thao tác. FE-1 sẽ kết nối luồng chạy thật.
  - Lint, TypeScript và build đạt. Vitest đạt 12/12, pytest đạt 30/30. Các test đặt cạnh component bằng `import.meta.vitest` và được loại khỏi bản build.
  - Chromium kiểm tra giao diện ở 320–1350 px, nút cao 32 px, bo góc 7 px, chấm 6 px, điều hướng bàn phím và không có khung hình canvas mới khi bật giảm chuyển động.
  - Uvicorn dùng MockProvider. `GET /health` trả 200 trực tiếp và qua `/api/health`. `POST /runs` thiếu thông tin xác thực trả 401 ở cả hai đường dẫn. Giữ nguyên contract.

- **2026-12-29 · [Đặc tả 1.1](design.md)** — §2 quy định màu chữ phụ, tương phản và hiệu ứng mùa mặc định tắt. §7.1–§7.4 bổ sung i18n, tám trạng thái chung, xử lý thiếu nhãn và lọc Markdown. FE-9 cần đo CPU khi chạy cùng Ollama. Các tiêu chí này chờ triển khai và kiểm thử.

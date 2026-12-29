# DESIGN — AgentForge Research (Frontend & UX Specification)

> **Phiên bản 1.1** · 2026-12-29 · Nhánh `frontend(design)`
> **Mốc áp dụng:** Theo [plan.md](plan.md), v1 tập trung CLI + FastAPI cục bộ; giao diện đầy đủ triển khai ở **v2** (có thể dựng sớm UI kết nối API S2 + mock adapter theo [planFE.md](planFE.md)).
> **Bản vẽ tương tác tham chiếu:** `agentforge_design_preview.html` (Theme A v2 — Editorial Academic, unslopped, 4 mùa tươi sáng).

---

## 1. Mục tiêu & Nguyên tắc thiết kế

AgentForge Research là **bàn làm việc học thuật chạy local** cho nghiên cứu sinh luật VN–EU (và nhánh IT ở v2). Mọi quyết định UI/UX bám trực tiếp vào nguyên tắc sản phẩm ([brief.md §7](brief.md)) và ràng buộc phần cứng (`RAM 8GB`, tổng app + model local `≤ 6GB`):

1. **Trung thực hơn đẹp mắt:** Không giấu sự không chắc chắn. Tách rõ `QUOTE` / `PARAPHRASE` / `ANALYSIS`, luôn gắn nhãn xác minh cho mọi nhận định và hiển thị tuyên bố miễn trừ pháp lý (NP-4, L-07).
2. **Không nguồn bịa, có thể kiểm chứng ngay:** Mọi trích dẫn inline đều mở đúng đoạn văn bản gốc kèm trạng thái hiệu lực (L-02, L-03). `FABRICATED` bị loại khỏi `final.md` và chỉ xuất hiện trong nhật ký kiểm duyệt.
3. **Editorial Academic, chống "AI slop":** Không dùng bong bóng chat màu mè, gradient tím/xanh hay nút pill phồng to. Màu sắc chỉ mang ý nghĩa **trạng thái xác minh**, **cảnh báo an toàn** hoặc **CTA chính duy nhất**.
4. **Sáng, nhẹ và có nhịp thở:** Nền kem giấy dịu mắt kết hợp không khí chuyển mùa nhẹ nhàng kiểu Antigravity nhưng tươi sáng hơn, luôn giữ độ tương phản cao cho văn bản pháp lý dài.
5. **Local-first & tiết kiệm tài nguyên:** UI tiếng Việt chuẩn dấu Unicode NFC, bundle nhẹ, không thư viện nặng, tôn trọng `prefers-reduced-motion`.

---

## 2. Hệ thống thẩm mỹ (Theme A — Editorial Academic + 4 Mùa Tươi Sáng)

### 2.1 Bảng màu nền kem theo 4 mùa (mặc định: Xuân)

Bốn mùa dùng nền giấy sáng và chữ mực đậm. Mặc định là Xuân. Chọn mùa thủ công hoặc theo tháng chỉ đổi bảng màu và nền tĩnh. Hiệu ứng chuyển động có công tắc riêng, **mặc định tắt** (§2.4).

| Token CSS | Xuân (Mặc định · Hoa) | Hạ (Nắng sớm) | Thu (Lá hổ phách) | Đông (Sứ sáng) | Dark Reading (Tùy chọn) |
|---|---|---|---|---|---|
| `--af-bg` | `#FCF9F4` | `#FDFBF5` | `#FCF8F1` | `#F8FAFB` | `#171614` |
| `--af-surface` | `#FFFFFF` (`92%` alpha) | `#FFFFFF` (`92%` alpha) | `#FFFFFF` (`92%` alpha) | `#FFFFFF` (`92%` alpha) | `#1F1D1A` |
| `--af-sidebar` | `#F6F1E9` | `#F5F2E8` | `#F5EEE3` | `#F0F4F6` | `#131210` |
| `--af-subtle` | `#F0E9DE` | `#EFEAE0` | `#EFE5D6` | `#E8EEF1` | `#282521` |
| `--af-border` | `#E5DCD0` | `#E4DED2` | `#E4D8C7` | `#D9E2E6` | `#332F2A` |
| `--af-border-strong` | `#D0C4B4` | `#CEC6B6` | `#CEBEA8` | `#C0CDD3` | `#4A443C` |
| `--af-ink` | `#1C1B18` | `#1A1C1A` | `#201A15` | `#172024` | `#F2ECE3` |
| `--af-muted` | `#5C554B` | `#555952` | `#615447` | `#4E5E66` | `#ABA296` |
| `--af-faint` | `#6C645A` | `#61695E` | `#6C6055` | `#596973` | `#968C82` |
| `--af-accent` | `#2B5E48` (Legal Sage) | `#1E6B7B` (Coastal Teal) | `#A95324` (Maple Amber) | `#27585A` (Pine Teal) | `#6EB494` |
| `--af-accent-hover` | `#224C3A` | `#175663` | `#8C441D` | `#1E4547` | `#84C4A6` |
| `--af-accent-soft` | `#E8F2EC` | `#E5F1F3` | `#F7EAE0` | `#E5F0F0` | `#1E332A` |
| `--af-season-chip` | `#C95B74` | `#C98B14` | `#B85A26` | `#3D7BA6` | `#6EB494` |

**Quy tắc tương phản**

- Dùng `--af-muted` cho chữ phụ, ngày giờ, metadata, phím tắt và gợi ý, kể cả ở cỡ `11px`. Chỉ dùng `--af-faint` cho chi tiết trang trí hoặc điều khiển bị vô hiệu. Lý do vô hiệu vẫn dùng `--af-muted`.
- Chữ cần đạt ít nhất **4.5:1**, chấm trạng thái và chỉ báo focus ít nhất **3:1** so với nền liền kề. Đo trên `--af-bg`, `--af-surface`, `--af-sidebar` và `--af-subtle` của cả năm bảng màu. Khi có lớp mờ, gradient hoặc hạt, kiểm tra lại trên nền đã phối màu ở vị trí có độ tương phản thấp nhất.

### 2.2 Ngữ nghĩa màu cho 5 nhãn xác minh (`core-docs.md §6.2`)

Hiển thị dạng **dot-badge tối giản** (chấm màu `6px` + nhãn monospace), không dùng pill nền đậm tranh mắt với nội dung pháp lý:

| Nhãn | Dot color | Text color (Light) | Text color (Dark) | Ý nghĩa & xử lý UI |
|---|---|---|---|---|
| `VERIFIED_QUOTE` | `#2D8A5B` | `#1F5B3D` | `#8EE0B3` | Trích nguyên văn khớp tầng 1–2; hiển thị bình thường + mở được đoạn gốc |
| `VERIFIED_SOURCE` | `#3478B5` | `#1F4E78` | `#8FC0F5` | Diễn giải qua tầng 1 & tầng 3; hiển thị bình thường |
| `UNVERIFIED` | `#B17310` | `#8A5B0C` | `#F5C96B` | Không truy xuất hoặc kiểm tra được. Hiện viền vàng, nhãn chữ và lý do. |
| `UNSUPPORTED` | `#C95239` | `#963622` | `#F5A392` | Nguồn có thật nhưng không ủng hộ nhận định; gắn ưu tiên sửa ở vòng revise |
| `FABRICATED` | `#B83A44` (sáng) / `#C44952` (tối) | `#8A262E` | `#F29BA2` | Chỉ hiện nội dung gạch ngang ở mục “Đã loại bỏ” của nhật ký kiểm duyệt. Nếu lọt vào `final.md`, áp dụng §7.3. |

### 2.3 Typography

Dùng **font hệ thống + serif học thuật** để không phụ thuộc CDN và giảm thời gian tải/RAM (có thể tự host font nhẹ ở v2 nếu kiểm tra dấu tiếng Việt cần thiết):

- **Tiêu đề và trích nguyên văn** dùng `--af-display` với `Georgia, "Iowan Old Style", "Palatino Linotype", Cambria, serif`. Nếu dấu bị lệch hoặc cắt trên hệ điều hành đích, thử `Cambria, "Times New Roman", serif` và kiểm tra lại theo §7.1.
- **UI & Nội dung chính (`--af-body`):** `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`.
- **Mã, Locator, Hash, Số liệu (`--af-mono`):** `ui-monospace, "Cascadia Code", "SFMono-Regular", Menlo, monospace` với `font-variant-numeric: tabular-nums`.
- **Cỡ chữ** tối thiểu `11px` chỉ dành cho metadata và `kbd`, dùng `--af-muted`. Nội dung chính dùng `13.5px–14.5px` với line-height `1.65` cho vùng đọc `final.md`.

### 2.4 Hiệu ứng mùa và chuyển động

- **Mặc định tắt.** Vẫn hiển thị màu mùa và `radial-gradient` tĩnh ở góc trên phải, sau nội dung (`pointer-events: none`). Khi tắt, không khởi tạo canvas, không lên lịch vẽ và dùng `backdrop-filter: none` cho lớp theo mùa.
- **Khi người dùng bật**, chỉ vẽ nếu tab đang hiện, hệ điều hành không yêu cầu giảm chuyển động và không có lần chạy nào đang xử lý. Dùng một vòng `requestAnimationFrame` cho tối đa 20 hạt phía sau nội dung. Chỉ trong thời gian này mới cho phép `backdrop-filter: blur(4px)` trên thẻ. Mỗi mùa có một kiểu hạt riêng.
  - **Xuân:** cánh hoa đào/mai hồng phấn (`#F4B6C2`, `#FAD2DB`, `#F7C6A3`) rơi nghiêng chậm.
  - **Hạ:** hạt nắng và sương biển (`#F6C85F`, `#8ED3DE`, `#F9E0A2`) bay lên rất chậm.
  - **Thu:** lá phong/ngân hạnh hổ phách (`#DE8E4F`, `#E7B162`, `#C96F4B`) lượn nhẹ.
  - **Đông:** tinh thể tuyết sáng (`#98C9E8`, `#C6E2F5`, `#FFFFFF`) mảnh, trên nền sứ sáng.
- **Micro-interactions & Transitions:**
  - Đường cong chuẩn: `--ease-out-expo: cubic-bezier(0.22, 1, 0.36, 1)`.
  - Chuyển tab/màn hình: `fadeSlideIn` (`6px` translateY, `320ms`).
  - Segmented control (`low/medium/high`): thanh trượt chia sẻ trạng thái (`280ms`).
  - Active SSE step: `gentlePulse` mảnh quanh viền trên (`2.2s`).
- **Khi trạng thái thay đổi**
  - Hủy vòng vẽ bằng `cancelAnimationFrame`, ẩn lớp hạt và bỏ blur ngay khi tab ẩn, có run bắt đầu xử lý hoặc sửa bản nháp, hay `prefers-reduced-motion: reduce` có hiệu lực. Khi giảm chuyển động, bỏ cả chuyển cảnh và nhịp `gentlePulse`. Dùng chữ và viền tĩnh để báo tiến độ.
  - Khi chưa biết trạng thái run hoặc mất kết nối, giữ nền tĩnh. Chỉ khởi động lại một vòng vẽ khi mọi điều kiện đều thỏa và công tắc vẫn bật. Dọn vòng vẽ và bộ lắng nghe khi tháo component.
  - **FE-9** đo CPU và RAM của giao diện cùng Ollama trên máy 8 GB khi tab hiện, tab ẩn và trong lúc suy luận. So sánh cùng tác vụ khi công tắc tắt và bật. Ghi số đo thực tế, xác nhận không còn khung hình hạt khi phải dừng và tổng RAM ứng dụng cùng model ≤ 6 GB.

---

## 3. Hệ thống nút & Control ("Unslopped Precision Kit")

| Thành phần | Quy chuẩn | Chống slop (KHÔNG làm) |
|---|---|---|
| **Primary Button** | Cao `32px`, padding `0 12px`, `border-radius: 7px`, màu `--af-accent`, highlight `inset 0 1px 0 rgba(255,255,255,0.22)`, press `scale(0.985)`, kèm `<kbd>` hint tinh tế (`⌘↵`) | Không `rounded-full` phồng, không bóng đổ `shadow-xl`, không emoji trang trí |
| **Secondary Button** | Cao `32px`, nền `rgba(255,255,255,0.88)`, viền hairline `1px --af-border-strong` | Không viền đôi, không fill màu nền nặng |
| **Ghost Button** | Không viền, nền trong suốt, hover hiện `--af-subtle` | Không dùng quá 1 primary cạnh nhau |
| **Quiet Danger (Từ chối)** | Mặc định viền hairline + chữ trầm `#7D3B37`; **chỉ** hiện nền `#FDF2F1` và viền `#D9A19B` khi hover/focus | Không tô nguyên khối đỏ chói gây hoảng |
| **Segmented Control** | Track `--af-subtle`, 1 thumb trắng trượt mượt bằng `transform` | Không xếp 3 nút viền rời rạc |
| **Underline Tabs** | Gạch chân `1.5px --af-accent` cho Inspector và filter `verification.md` | Không dùng dãy pill nhiều màu |
| **Sidebar Nav** | Chiều cao `32px`, vạch dọc `2.5px` bên trái cho mục active | Không bọc mỗi mục trong thẻ box riêng |
| **Dot-badge** | Chấm `6px` + text monospace gọn | Không dùng badge hộp màu sặc sỡ phủ khắp văn bản |

---

## 4. Kiến trúc thông tin & Bố cục 3 vùng thu gọn

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Top Chrome: Logo · 127.0.0.1 · Mùa · Profile/Cloud · RAM/Model · Theme │
│ Quiet Disclaimer Bar (L-07): "Hỗ trợ nghiên cứu, không phải tư vấn..."  │
├────────────────┬─────────────────────────────────┬──────────────────────┤
│ LEFT SIDEBAR   │ CENTER WORKSPACE                │ RIGHT INSPECTOR      │
│ (232px, ẩn mở) │ (fluid, minmax(0, 1fr))         │ (320px–420px, ẩn mở) │
│                │                                 │                      │
│ + Lần chạy mới │ • Composer + Scope Form         │ Tabs:                │
│ • Nghiên cứu   │ • Pipeline 7 bước + Log truy    │ • Artifact viewer    │
│ • Duyệt plan   │   xuất (đã tìm/chưa mở)         │   (brief/scope/plan/ │
│ • Kiểm duyệt   │ • Output Reader (final.md) /    │    run.yaml/draft)   │
│ • Bảng so sánh │   Comparison Table / Gate /     │ • Split-view Source  │
│ • Kho tri thức │   Verification / Vault /        │   (mở đoạn gốc +     │
│ • Quy tắc G/L/U│   Schedules / IT Mermaid        │    hiệu lực L-02/03) │
│ • Lịch & RAM   │                                 │ • Review Comments    │
│                │                                 │   (gom đợt revise)   │
│ Nguồn (☑ bật/  │                                 │                      │
│ tắt → scope)   │                                 │                      │
│ Lịch sử chạy   │                                 │                      │
└────────────────┴─────────────────────────────────┴──────────────────────┘
```

Responsive (< `1024px` / màn hình laptop nhỏ): cho phép thu gọn độc lập Sidebar trái và Inspector phải (phím tắt `[` và `]`); trên mobile/hẹp, Inspector mở dạng drawer/sheet chồng nhẹ thay vì đẩy xuống cuối trang.

---

## 5. Đặc tả chi tiết theo mức ưu tiên (`Need` / `Recommend` / `Optional`)

### 5.1 Nhóm **Need** (Bắt buộc ở v2 — gắn nguyên tắc sản phẩm & phần cứng)

| # | Thành phần | Tham chiếu | Đặc tả UI/UX | API / Dữ liệu |
|---|---|---|---|---|
| N1 | **Bố cục 3 vùng thu gọn** | NotebookLM | Left (Nguồn/Vault/Lịch sử) · Center (Phiên làm việc) · Right (Artifact/Nguồn/Kiểm duyệt); nút thu gọn & phím tắt `[` / `]`. | Trạng thái layout lưu `localStorage` |
| N2 | **Trích dẫn inline (hover + click)** | NotebookLM, Elicit | Mỗi chip trích dẫn `[1 · VERIFIED_QUOTE]` ngay cạnh câu; **hover** hiện popover đoạn nguyên văn + hiệu lực; **click** mở thẳng đúng locator ở Split-View Source Reader và highlight đoạn khớp. | `[S4/EXT]` `sources.json` + endpoint đoạn nguồn |
| N3 | **5 nhãn xác minh và bộ lọc** | Harvey, CoCounsel | Lọc theo năm nhãn §6.2. Đếm riêng nhận định thiếu nhãn. Chỉ hiện `FABRICATED` ở khu “Đã loại bỏ” theo §7.3. | `[S4/S5]` `GET /runs/{id}/verification` |
| N4 | **Cổng duyệt `plan` / `scope` / `draft` + bình luận inline** | Antigravity | Hiển thị bảng bước, `payload_hash` SHA-256, nút **Duyệt kế hoạch** / **Từ chối** (xử lý `409 Conflict` khi hash lệch). Cho phép bôi đen/chọn đoạn trong artifact để gắn **bình luận inline**, gom thành 1 đợt gửi review cho vòng revise. | **S2 live** cho `plan` (`POST /runs/{id}/approve`); `[EXT]` cho `scope`/`draft` & review comments |
| N5 | **Tiến độ 7 bước + nhật ký truy xuất** | CoCounsel, Antigravity | Stepper mảnh 7 ô (`brief → scope → plan → router → context → execute → verify`) cập nhật SSE; mở rộng xem **retrieval log** gồm: truy vấn đã chạy, tài liệu đã mở, **tài liệu chưa mở / từ khóa chưa thử** (khắc phục điểm mù trích dẫn Harvey lưu ý). | `[S5]` `GET /runs/{id}/events` (SSE) + log event `[EXT]` |
| N6 | **Huy hiệu hiệu lực & ngày áp dụng** | Theo Luật | Trong mọi thẻ trích dẫn luật & Split-View nguồn hiển thị: `Hiệu lực từ YYYY-MM-DD`, trạng thái (`Còn hiệu lực` / `Sửa đổi` / `Hết hiệu lực` / `UNVERIFIED` kèm cảnh báo L-02/L-03) và mốc `date_cutoff`. | `[S3/S4]` metadata `sources` |
| N7 | **Bảng model/profile/quota/chi phí & cảnh báo cloud egress** | Đặc thù AgentForge | Trên top chrome & drawer: profile (`free-local` / `free` / `hybrid` / `paid`), model đang nạp, call/cost budget, RAM (`x / 6.0 GB`). Khi profile không phải `free-local` và sắp gọi API cloud: **modal/banner cảnh báo nêu rõ dữ liệu nào sẽ gửi ra ngoài** (G-07, NP-6) trước khi xác nhận. | **S2 live** `GET /health`, `GET /runs/{id}`; `[S5+]` `GET /usage` & cổng `cloud_egress` `[EXT]` |
| N8 | **Quản lý lịch tự động & chạy bù** | Đặc thù AgentForge | Danh sách lịch YAML (`daily_digest`, cron, timezone, budget riêng), trạng thái `đã chạy bù` / `bỏ qua`, công tắc bật/tắt, số mục chống trùng (`sent_items`) và ghi chú cố định **"Chỉ chạy khi máy bật"**. | `[S7]` `GET/POST/PATCH /schedules` |
| N9 | **Tuyên bố miễn trừ pháp lý (L-07)** | NP-4, L-07 | Thanh mảnh luôn hiện cạnh mọi đầu ra `final.md` và trong bản xuất (Markdown/Word/Excel): *"Hỗ trợ nghiên cứu, không phải tư vấn pháp lý."* | Tĩnh + gắn footer bản export |
| N10 | **Ngôn ngữ, khả năng đọc và tài nguyên** | Ràng buộc v1/v2 | Áp dụng §7.1–§7.4 cho mọi màn hình. Giữ bundle lõi < 250 KB gzip, tải Mermaid và xuất tệp khi cần. Hiệu ứng mùa mặc định tắt theo §2.4. | Kiểm định FE-9 |
| N11 | **Nhánh IT: Trình xem ERD/luồng Mermaid có cổng duyệt** | Antigravity | Chỉ kích hoạt ở nhánh IT (v2): render `erd.md` và `flows.md` bằng Mermaid (lazy-load), zoom/pan nhẹ, kèm nút duyệt + bình luận inline sau bước ERD và sau bước Plan (§13). | `[v2-IT]` API IT branch |

### 5.2 Nhóm **Recommend** (Nên có để dùng hằng ngày & cạnh tranh)

| # | Thành phần | Tham chiếu | Đặc tả UI/UX |
|---|---|---|---|
| R1 | **Bảng trích xuất so sánh (custom columns)** | Elicit, Consensus | Dành cho `law_compare`: hàng là văn bản/nguồn (VN & EU), cột tùy chỉnh (điều khoản, phạm vi, chế tài, hiệu lực, ngoại lệ), lưu mẫu cột dùng lại; bấm ô mở đúng đoạn trích nguồn. |
| R2 | **Split-View xem nguồn song song bản nháp** | NotebookLM | Mở văn bản luật gốc bên phải cạnh `draft.md` / `final.md` ở giữa, cuộn độc lập, tô sáng câu đang đối chiếu. |
| R3 | **Checkbox bật/tắt từng nguồn** | NotebookLM | Trong Left Sidebar danh sách nguồn (`local_files`, `eurlex`, ...), tích chọn để ánh xạ thẳng sang `allowed_sources` khi tạo `scope.md`. |
| R4 | **Form chốt `scope.md`** | NotebookLM | Form có cấu trúc thay vì chỉ gõ chat: `output_type`, `length` (`words/pages/items`), `language`, `citation_style` (`OSCOLA`/`APA`/`tự do`), `date_cutoff`, `jurisdictions`, hiển thị trước các rule `G/L/U` sẽ áp dụng. |
| R5 | **Xuất tài liệu giữ nguyên trích dẫn** | Elicit, NotebookLM, Harvey | Export `Markdown` (kèm footnotes), `BibTeX` / `RIS`, bảng so sánh ra `CSV` / `Excel`, bản nháp ra `Word (.docx)` kèm mục tài liệu tham khảo & nhãn L-07. |
| R6 | **Lịch sử lần chạy + tìm kiếm/lọc/sao** | Harvey, NotebookLM | Danh sách runs có tìm kiếm, lọc theo domain/effort/trạng thái, gắn sao (`starred`), mở lại toàn bộ artifact tự lưu từ `vault/runs/<id>/`. |
| R7 | **Trình duyệt Vault (L0/L1/L2 & backlinks)** | Obsidian, NotebookLM | Duyệt ghi chú, xem liên kết ngược `[[...]]`, chuyển chế độ xem `L0` (1 dòng) / `L1` (3–5 câu) / `L2` (đầy đủ) và thấy dung lượng token đã nạp vào `context.md`. |
| R8 | **Quản lý rule G/L/U & vi phạm theo ID** | Antigravity | Xem/sửa rule người dùng (`style.md` — U), xem chỉ đọc rule bắt buộc (`G`, `L`), đánh dấu trực tiếp vi phạm theo mã ID (`L-02`, `G-01`…) từ `verification.md`. |
| R9 | **IT: Diff, test & API walkthrough** | Antigravity | Xem diff code theo sprint, bình luận theo dòng, tóm tắt kết quả `pytest` và `httpx` API checks sau mỗi sprint (không chặn luồng đọc). |
| R10 | **Thu gọn panel & Sáng/Tối** | NotebookLM | Mặc định nền kem sáng theo mùa; tùy chọn Dark Reading cho làm việc ban đêm; thu gọn panel cho màn hình nhỏ. |

### 5.3 Nhóm **Optional** (Hoãn / có điều kiện — KHÔNG đưa vào lộ trình chính v2)

| Tính năng | Ghi chú & lý do hoãn |
|---|---|
| Đồng thuận kiểu Consensus Meter | Dễ đơn giản hóa quá mức với câu hỏi pháp lý có nhiều cách hiểu; cân nhắc kỹ trước khi làm |
| Phân loại trích dẫn `supporting` / `contrasting` / `mentioning` | Hợp với án lệ EU (Scite/Harvey); lên kế hoạch ở **v3** |
| Đồng bộ Zotero | Đợi nhu cầu thật; xuất/nhập BibTeX & RIS đủ cho v2 |
| Graph view của vault | Đẹp nhưng ít giá trị tra cứu hằng ngày |
| Mind map cho dàn ý | Chỉ cân nhắc nếu người dùng cần; audio/flashcard không phục vụ kiểm chứng |
| Gợi ý câu hỏi/hành động theo ngữ cảnh | Dễ làm ồn giao diện học thuật |
| Chia sẻ cộng tác & bản mobile | Chỉ triển khai khi lên bản web công khai (**v3**) |

---

## 6. Ánh xạ Contract Backend (Tránh giả định API — `core-docs.md §16.2`)

| Nhóm UI | Trạng thái hiện tại (Sprint 2) | Cần bổ sung ở Backend (`[S3–S7]` / `[EXT]`) |
|---|---|---|
| Health & models | **Live:** `GET /health` | Bổ sung RAM tiến trình & model Ollama đang nạp `[EXT]` |
| Tạo & xem 1 run | **Live:** `POST /runs`, `GET /runs/{id}` | Bổ sung `GET /runs` (list, filter, search, starred) `[EXT]` |
| Duyệt `plan` | **Live:** `POST /runs/{id}/approve` (`plan` + `payload_hash`) | Mở rộng `scope`, `draft`, `cloud_egress` và mảng `comments[]` cho revise `[EXT]` |
| Stream tiến độ & retrieval log | Chưa có | **S5:** `GET /runs/{id}/events` (SSE) + event loại `retrieval_log` `[EXT]` |
| Đọc/lưu Artifact | Chưa có | **S5:** `GET /runs/{id}/artifacts/{name}` |
| Kiểm duyệt & nguồn gốc | Chưa có | **S4/S5:** `GET /runs/{id}/verification` + endpoint lấy text/locator đoạn nguồn `[EXT]` |
| Vault search & L0/L1/L2 | Chưa có | **S6:** `GET /vault/search?q=` + `GET /vault/notes/{id}` (kèm backlinks) `[EXT]` |
| Quản lý rule G/L/U | Đọc file trong `engine.py` | Endpoint đọc `G/L` (read-only) & đọc/ghi `vault/profile/style.md` `[EXT]` |
| Lịch tự động | Chưa có | **S7:** `GET/POST/PATCH /schedules` |
| Chi phí & quota | Chưa có | **S5+:** `GET /usage` |

> **Nguyên tắc FE:** Trong khi backend còn đang hoàn tất S3–S7, frontend dùng **Repository/Adapter interface** có 2 chế độ: `live` (nối thẳng `GET /health`, `POST /runs`, `GET /runs/{id}`, `POST /runs/{id}/approve` của S2) và `mock` (dữ liệu giả lập đúng schema §4, §6, §12 để dựng và kiểm thử toàn bộ UI).

---

## 7. Bảo mật, Khả năng truy cập & Kiểm định UI

- **Token cục bộ:** Nhập `AGENTFORGE_TOKEN` qua màn hình thiết lập kết nối, chỉ giữ trong `sessionStorage`/memory theo lựa chọn người dùng (không ghi vào log, URL query hay repo). Không bao giờ lưu API key cloud ở frontend.
- **CORS & Bind:** Giao tiếp duy nhất với `http://127.0.0.1:<port>` (dev server dùng Vite proxy tới FastAPI để không phải nới CORS công khai).
- **Keyboard-first:** `⌘↵` / `Ctrl+↵` gửi prompt, `[` / `]` thu gọn panel trái/phải, `Esc` đóng popover/modal, `↑/↓` chuyển nhận định trong `verification.md`.
- **Accessibility:** `prefers-reduced-motion` tắt canvas hạt, `focus-visible` ring sắc nét, nhãn trạng thái luôn kèm chữ (không chỉ dựa vào màu dot).
- **Hiệu năng 8GB RAM:** Theo dõi bộ nhớ heap/RSS của trình duyệt/Tauri webview khi mở đồng thời cùng `qwen3:1.7b` trên Ollama. Không bundle thư viện charting/editor nặng khi chưa cần.

### 7.1 Ngôn ngữ và tiếng Việt (i18n)

- Mặc định dùng tiếng Việt (`vi`). Người dùng có thể chọn tiếng Anh (`en`). Đặt chuỗi trong `frontend/src/i18n/vi.json` và `frontend/src/i18n/en.json`, cùng bộ khóa. Component chỉ gọi khóa dịch, kể cả với thông báo lỗi, tooltip, tên truy cập và hành động. Nếu thiếu bản dịch tiếng Anh, dùng chuỗi `vi`.
- Cập nhật `lang` của trang khi đổi ngôn ngữ. Giữ nguyên nội dung nguồn, mã nhãn, ID và locator. Chuẩn hóa Unicode NFC trên bản dùng để hiển thị, tìm kiếm và tô sáng. Giữ nguyên dấu tiếng Việt và các byte gốc dùng để kiểm tra `payload_hash`.
- **Kiểm thử** đối chiếu khóa và biến nội suy giữa hai tệp. Giả lập chuỗi dài gấp đôi trên màn hình hẹp, kiểm tra nút, tab, bảng, banner và hộp thoại không che chữ hoặc mất hành động. Trên Windows và macOS, hiển thị “Điều 12, khoản 3: thể chế, nghị định” ở cả NFC và NFD. Kiểm tra dấu chồng, xuống dòng và vị trí tô sáng bằng font chính lẫn font dự phòng.

### 7.2 Tám trạng thái giao diện

Dùng chung component `ViewState` cho cả `mock` và `live`. Component nhận loại trạng thái, khóa dịch và hàm xử lý hành động. Các giá trị dưới đây thuộc giao diện, không bổ sung mã trạng thái cho API.

| Trạng thái | Thông điệp mặc định (vi) | Hành động |
|---|---|---|
| Đang tải (`loading`) | Đang tải dữ liệu… | Dừng tải |
| Rỗng (`empty`) | Chưa có lần chạy nào. | Tạo lần chạy |
| Lỗi (`error`) | Không thể tải dữ liệu. | Thử lại |
| Backend không phản hồi (`offline`) | Dịch vụ trên máy chưa phản hồi. | Kiểm tra kết nối |
| Hết quota hoặc ngân sách (`limit`) | Đã hết lượt gọi hoặc ngân sách cho lần chạy này. | Xem hạn mức |
| Đang chạy (`running`) | Yêu cầu đang được xử lý. | Xem tiến độ |
| Đã hủy (`cancelled`) | Lần chạy đã bị hủy. | Mở bản nháp mới |
| Dữ liệu một phần (`partial`) | Đã có một phần kết quả. Một số mục vẫn còn thiếu. | Tải lại phần còn thiếu |

- Điều chỉnh câu chữ theo đối tượng của màn hình. Khi có dữ liệu một phần, giữ nội dung đã kiểm tra, chỉ rõ phần thiếu và giới hạn thao tác tải lại ở phần đó. Chỉ hiện trạng thái rỗng sau khi đọc thành công.
- “Dừng tải” chỉ hủy yêu cầu đọc phía client. “Thử lại” và “Kiểm tra kết nối” không tự gửi lại prompt, tạo run hay duyệt kế hoạch. `waiting_approval` luôn hiện cổng duyệt N4, không bị màn hình tiến độ che khuất.
- **Kiểm thử** đủ tám trạng thái ở cả hai ngôn ngữ. Mỗi trạng thái có chữ, một hành động dùng được bằng bàn phím và thông báo cho trình đọc màn hình (`role="status"` cho cập nhật thông thường, `role="alert"` cho lỗi cần xử lý ngay).

### 7.3 Nhận định thiếu nhãn và lỗi kiểm duyệt

Kiểm tra từng nhận định trước khi đưa vào `OutputReader`. Dùng cùng quy tắc cho xem trước, sao chép và xuất tệp. Luôn giữ tuyên bố **“Hỗ trợ nghiên cứu, không phải tư vấn pháp lý.”** cạnh đầu ra và trong bản xuất.

| Dữ liệu nhận được | Hiển thị và thống kê |
|---|---|
| Nhãn thiếu, `null`, rỗng hoặc không nhận diện được | Giữ nhận định kèm banner **“Thiếu nhãn xác minh, chưa được kiểm chứng”** ngay cạnh câu. Không gán `VERIFIED_*` hay tự đổi thành `UNVERIFIED`. Tăng bộ đếm **Thiếu nhãn** trong phần tổng hợp kiểm duyệt. |
| Nhãn `UNVERIFIED` hợp lệ | Giữ nhãn và lý do theo §2.2. Không cộng vào **Thiếu nhãn**. |
| `FABRICATED` xuất hiện trong `final.md` | Thay nhận định bằng khối **“Lỗi hệ thống. Nội dung đã bị loại nhưng vẫn xuất hiện trong kết quả.”** và nút **“Xem kiểm duyệt”**. Không đưa nội dung gốc vào DOM, tooltip, cây trợ năng, clipboard hoặc bản xuất. Chỉ cho xem nội dung gạch ngang tại mục **Đã loại bỏ** của nhật ký kiểm duyệt. |

Đếm mỗi nhận định thiếu nhãn một lần trong toàn bộ lần chạy, bất kể bộ lọc. Những nhận định này nằm trong mẫu số của độ phủ nhãn và không được tính vào tử số. Đây là cảnh báo dữ liệu của giao diện, không tạo nhãn backend thứ sáu.

**Kiểm thử FE-4** dùng mẫu có hai nhận định thiếu nhãn, một `UNVERIFIED` và một `VERIFIED_QUOTE`. Kỳ vọng hai banner, bộ đếm 2 và độ phủ 2/4. Thêm mẫu riêng có `FABRICATED` trong `final.md` và xác nhận chỉ còn cảnh báo tại vị trí đó, kể cả khi hiển thị dữ liệu một phần.

### 7.4 Hiển thị Markdown an toàn (sanitize)

- Dùng chung cấu hình `react-markdown`, `remark-gfm` và `rehype-sanitize` cho artifact, ghi chú, trích đoạn nguồn và bản xem trước. Bỏ HTML thô (`skipHtml`), không bật `rehype-raw` hoặc chèn HTML trực tiếp.
- Sau khi phân tích Markdown và giải mã thực thể, kiểm tra URL bằng bộ phân tích URL. Chỉ cho phép URL tuyệt đối có giao thức `http:`, `https:` hoặc `mailto:`. Với URL lỗi, đường dẫn không có giao thức hoặc giao thức khác, chỉ giữ chữ, loại bỏ đích bấm. Chặn cả `javascript:` và `data:`, kể cả khi viết hoa xen kẽ.
- Liên kết ngoài dùng `target="_blank"` và `rel="noopener noreferrer"`. Không tự tải ảnh từ xa, tạo ảnh thu nhỏ hoặc tải trước URL. Chuyển ảnh Markdown thành liên kết dùng mô tả ảnh làm nhãn, áp dụng cùng bộ lọc URL. Nếu đích bị chặn thì chỉ hiện mô tả.
- **Kiểm thử** với HTML chứa `<script>` hoặc `onerror`, `[mở](JaVaScRiPt:alert(1))`, `[mở](javascript&colon;alert(1))`, `[mở](data:text/html,abc)` và `![ảnh](https://example.org/pixel.png)`. Xác nhận không thực thi mã, không còn URL bị chặn trong DOM và không có yêu cầu mạng khi render. Kiểm tra cả ba giao thức hợp lệ và hai thuộc tính bảo vệ liên kết ngoài.

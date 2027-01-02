# PLAN — AgentForge Research

> Kế hoạch triển khai. Đọc `brief.md` (bối cảnh) và `core-docs.md` (contract) trước. File này là **nguồn sự thật về tiến độ**: tick checklist khi xong.
> Phiên bản: 0.1 · 2026-12-23

## 0. Cách làm việc mỗi sprint

```
1. Đọc docs: INDEX → mục sprint này → đúng section core-docs liên quan
2. Thực hiện module (≤ 5 task, ≤ 8 tệp thay đổi)
3. Test với MockProvider / dữ liệu mock (pytest)
4. Chạy server cục bộ (uvicorn) và kiểm thử chức năng
5. Kiểm thử API (httpx / curl) theo acceptance của sprint
6. Cập nhật plan.md (tick), CHANGELOG.md, core-docs.md nếu đổi contract
```

**Định nghĩa "xong" (DoD) cho mọi sprint:** acceptance đạt, `pytest` xanh, không thêm dependency nặng chưa ghi lý do, docs cập nhật, không có kiểm duyệt nào bị tắt.

**Quy tắc chia việc:** nếu một sprint cần hơn 5 task hoặc 8 tệp thì tách thành hai sprint.

**Quy tắc cô lập nhánh ([AGENTS.md](../AGENTS.md)):** Trên nhánh `main` (backend), chỉ sửa phạm vi backend — **KHÔNG** sửa `frontend/`, `docs/design.md`, `docs/planFE.md` hay tệp thuộc sprint frontend đang chạy trên `frontend(design)` để tránh conflict khi merge.

## 1. Lộ trình tổng

| Phiên bản | Mục tiêu | Điều kiện qua cửa |
|---|---|---|
| **v1** | Lõi nghiên cứu luật VN–EU: pipeline 7 bước, connector, verifier, vault, lịch cơ bản, CLI+API | 0 nguồn bịa trên golden set; 100% nhận định có nhãn; RAM ≤ 6GB |
| **v2** | Nhánh IT, giao diện app local, MCP adapter, kênh gửi ngoài app; Rust nếu đo cần | Nhánh IT qua kiểm thử mock; UI dùng được hằng ngày |
| **v3** | Hoàn thiện chất lượng AI và app; chuẩn bị public (web) | Golden set mở rộng; rà soát pháp lý dữ liệu; tài khoản/lưu trữ/bảo mật |

Mốc thời gian chưa đặt: ước lượng sau Sprint 0 khi biết độ khó thật của connector và chất lượng model free.

## 2. v1 — các sprint

### Sprint 0 — Spike (xác minh trước khi xây)
Mục tiêu: **loại bỏ giả định chưa kiểm chứng**. Mỗi spike ghi kết quả vào `docs/spikes/<tên>.md` với kết luận `GO` / `NO-GO` / `GO-có-điều-kiện`.

- [x] S0.1 EUR-Lex/Cellar: truy vấn SPARQL một văn bản (theo CELEX), tải toàn văn, trích xuất điều khoản (locator). Ghi giới hạn tốc độ, định dạng, ngôn ngữ. [GO-có-điều-kiện](spikes/eurlex.md).
- [x] S0.2 Semantic Scholar API: tìm bài theo chủ đề, lấy DOI, tóm tắt; ghi giới hạn và yêu cầu khóa. [NO-GO không khóa](spikes/scholar.md) do 429, chưa lấy được kết quả thật.
- [x] S0.3 vbpl.vn: cách truy cập hợp pháp (API hay trang web), **đọc điều khoản sử dụng**, khả năng lấy điều/khoản và hiệu lực. Nếu NO-GO → `local_files` là đường chính. [NO-GO](spikes/vbpl.md) do 403, đã đọc quy chế chung nhưng chưa xác minh điều khoản riêng.
- [x] S0.4 Baseline model trên máy mục tiêu: Ollama + 2–3 model nhỏ; đo RAM đỉnh, token/giây, chất lượng tiếng Việt trên 10 câu pháp lý mẫu. [Kết quả ba model](spikes/ollama.md).
- [x] S0.5 Chọn ngưỡng và quyết định: model mặc định cho `fast`/`smart`, ngưỡng quote match, danh sách connector v1. [ADR-09](decisions/ADR-09-sprint-0.md).

**Acceptance:** 4 tệp spike + một tệp quyết định; cập nhật §11 và §9 của `core-docs.md`.

### Sprint 1 — Nền tảng
- [x] S1.1 Tái cấu trúc repo theo `core-docs.md` §3 (giữ mã đã có).
- [x] S1.2 Pydantic models cho artifact (brief/scope/plan/run) + đọc/ghi markdown có front matter.
- [x] S1.3 SQLite schema (§7) + lớp `Storage` trừu tượng.
- [x] S1.4 Run workspace `vault/runs/<id>/`.
- [x] S1.5 FastAPI: `/health`, `POST /runs` (khung), `GET /runs/{id}`; CLI tương ứng.

**Acceptance:** tạo run rỗng qua API và CLI, thấy thư mục + bản ghi DB; `pytest` xanh.

### Sprint 2 — Bước 1–4 (brief, scope, plan, router)
- [x] S2.1 Agent `briefer` tạo `brief.md` với tối đa 3 câu hỏi làm rõ.
- [x] S2.2 Agent `scoper` và bộ nạp quy tắc hợp nhất ba tầng G/L/U vào `scope.md`.
- [x] S2.3 Agent `planner` tạo `plan.md`, cổng duyệt `POST /runs/{id}/approve`.
- [x] S2.4 Router thuần code đọc `effort.yaml` và ghi `run.yaml` theo từng bước.
- [x] S2.5 Engine chạy bước 1–4 theo effort (đường tắt low/medium/high).

**Acceptance** đạt ngày 29/12/2026 với `MockProvider`. Từ prompt tạo đủ 4 artifact hợp lệ theo schema. `low` bỏ gọi planner, dùng kế hoạch tự động. `high` chờ duyệt. Xem [cách chạy lại](MultiAgent/codebase/sprint-status.md#chạy-lại-sprint-2).

### Sprint 3 — Connector và bộ nhớ đệm nguồn
- [x] S3.1 `Connector`, `SourceRef`, `SourceDoc` và cache bản gốc theo SHA-256 trong `vault/sources/`.
- [x] S3.2 `local_files` đọc PDF có lớp chữ, DOCX và Markdown. Lập bản đồ trang, đoạn và tiêu đề điều, khoản, điểm tiếng Việt nhận diện được.
- [x] S3.3 `eurlex` tra CELEX và lấy XHTML Anh/Pháp theo [S0.1](spikes/eurlex.md). Giữ trạng thái hiệu lực `UNVERIFIED`.
- [ ] S3.4 **Hoãn** `scholar` theo [S0.2](spikes/scholar.md). Ba lần HTTP 429 khi không có khóa. Chỉ xét lại sau khi kiểm chứng được DOI, abstract và quyền sử dụng.
- [x] S3.5 **Bỏ** `vbpl` tự động theo [S0.3 NO-GO](spikes/vbpl.md). HTTP 403, chưa xác nhận quyền truy cập máy. Dùng `local_files` cho nguồn Việt Nam.

**Acceptance:** mỗi connector có test với dữ liệu ghi sẵn (fixture); tải một nguồn thật, lưu cache, `locator_exists` đúng/sai đúng.

**Nghiệm thu 29/12/2026** · 47 test đạt, gồm 17 test [connector](../tests/unit/test_connectors.py). Hai bản CELEX `32016R0679` đều khớp SHA-256 của S0.1, có đủ 99 điều và đọc lại được từ cache khi chặn mạng. Đối chiếu đúng nội dung `Article 5(1)(a)`, trả về sai cho `Article 5(3)` và `art_100`. Đã chạy Uvicorn và kiểm thử hồi quy API run với MockProvider.

**Câu hỏi mở** · Cần spike riêng để xác định bản hợp nhất và hiệu lực tại ngày yêu cầu. Điều kiện mở lại hai nguồn NO-GO được ghi trong S0.2 và S0.3.

### Sprint 4 — Bộ kiểm duyệt (verifier)
- [x] S4.1 `quote_match` (§6.3) với ngưỡng 95, kiểm tra số, phủ định và phần nối thêm.
- [x] S4.2 Tìm và tải đúng nguồn qua connector. Chỉ so khớp trong phạm vi locator đã dẫn.
- [x] S4.3 Gán năm nhãn (§6.2). Loại `FABRICATED` cả khi quote sai nhưng locator có thật.
- [x] S4.4 `support_check` tầng 3 qua Ollama cục bộ theo S0.4. Lấy mẫu theo `config/effort.yaml`. Tầng 1–2 luôn chạy.
- [x] S4.5 Ghi `verification.md` trước `final.md`. Chỉ đưa nhận định đã gắn nhãn và qua bộ lọc vào bản giao.

**Acceptance:** bộ test **cài sẵn trích dẫn bịa** (nguồn không tồn tại, quote sai, điều luật không có) → 100% bị phát hiện và loại; không có bịa lọt vào `final.md`.

**Nghiệm thu 02/01/2027** · [Bộ test Verifier](../tests/integration/test_verifier.py) loại đủ 10/10 ca bịa ở từng mức `low`, `medium`, `high`. Toàn bộ 76 test đạt. Uvicorn đã tạo và duyệt run bằng MockProvider. Gọi `verify_and_write` trực tiếp trên thư mục run đó đã loại 7/7 ca bịa và giữ 2/2 nhận định hợp lệ. Đã thử adapter Ollama với HTTP giả lập trên loopback, chưa đánh giá model thật.

**Còn mở** · Nối Verifier vào luồng thực thi tự động ở S5.5. Đo chất lượng tầng 3 trên golden set khi có model cục bộ và dữ liệu đã kiểm chứng.

### Sprint 5 — Thực thi (bước 6) và vòng sửa lỗi
- [ ] S5.1 Agent `retriever`: từ plan → gọi connector → `sources.json`.
- [ ] S5.2 Agent `writer` cho `summary`, `outline`, `idea_development`, `source_list`.
- [ ] S5.3 Kiểm tuân thủ `scope.md` (độ dài, ngôn ngữ, nguồn được phép).
- [ ] S5.4 Vòng revise: lỗi từ verifier → quay lại writer (tối đa `max_revisions`).
- [ ] S5.5 Engine nối bước 1–7 đầu-cuối + stream SSE.

**Acceptance:** chạy trọn một yêu cầu thật trên 3 loại đầu ra bằng model free; mọi nhận định có nhãn; tuân thủ ngân sách lượt gọi.

### Sprint 6 — Vault và context pack
- [ ] S6.1 Note store (front matter L0/L1/L2) + liên kết `[[...]]`.
- [ ] S6.2 Chỉ mục FTS5 + hash; cập nhật khi tệp đổi.
- [ ] S6.3 Tự sinh `INDEX.md`; tái sử dụng tóm tắt khi `hash` không đổi.
- [ ] S6.4 `context_pack` builder theo ngân sách token (§8.3).
- [ ] S6.5 Tích hợp vào bước 5; ghi danh sách ghi chú đã dùng vào `context.md`.

**Acceptance:** context pack nằm trong ngân sách (4k/8k); đổi một ghi chú chỉ tóm tắt lại ghi chú đó; đo và ghi lại mức token tiết kiệm so với nạp toàn bộ.

### Sprint 7 — Lịch tự động
- [ ] S7.1 Schema lịch YAML + `schedules`/`schedule_runs`.
- [ ] S7.2 Runner (APScheduler) + khởi động cùng app.
- [ ] S7.3 Chạy bù đúng một lần (§10) + thông báo "đã chạy bù".
- [ ] S7.4 Chống gửi trùng (`sent_items`) + ngân sách riêng.
- [ ] S7.5 Task `daily_digest` (pipeline `low`) + giao qua thông báo trong app/hệ điều hành; API `/schedules`.

**Acceptance:** giả lập đồng hồ: lịch 7h chạy đúng giờ; tắt máy qua 7h rồi bật lúc 9h → chạy bù một lần; hôm sau không gửi lại bài đã gửi.

### Sprint 8 — Golden set và harness đánh giá
- [ ] S8.1 Viết ≥ 50 case (luật VN, EU, so sánh), gồm ≥ 15 case đối kháng.
- [ ] S8.2 Harness chạy golden set → `eval_results`.
- [ ] S8.3 Báo cáo chỉ số (§15) và so sánh giữa các lần chạy.
- [ ] S8.4 Cổng regression: lệnh `agentforge eval` thất bại nếu `fabricated_rate > 0`.
- [ ] S8.5 Vòng sửa lỗi theo case thất bại: tái hiện → test → sửa → thêm vào golden.

**Acceptance:** báo cáo golden đầu tiên với model free; mọi lỗi nghiêm trọng đều có case tái hiện.

### Sprint 9 — Hoàn thiện v1
- [ ] S9.1 Đo RAM đỉnh, thời gian pipeline theo effort trên máy 8GB; đặt ngưỡng.
- [ ] S9.2 Xử lý lỗi và thông báo thân thiện (hết quota, mất mạng, model chưa tải).
- [ ] S9.3 Cài đặt đơn giản (hướng dẫn, `pipx`/script), tài liệu người dùng.
- [ ] S9.4 Rà soát: tuyên bố miễn trừ, quyền riêng tư, điều khoản nguồn dữ liệu.
- [ ] S9.5 Chạy toàn bộ golden set; chốt **v1 gate**.

**Acceptance (v1 gate):** `fabricated_rate = 0`, `label_coverage = 100%`, RAM ≤ 6GB, lịch đạt kiểm thử, docs khớp mã.

## 3. v2 — hướng dẫn (chi tiết hóa sau v1)

**Nhánh IT** (theo `core-docs.md` §13), mỗi sprint ≤ 5 task:
- I1 Đọc codebase → `codebase_map.md`, dựng ERD (Mermaid) và luồng → **người dùng duyệt**.
- I2 Sinh `rules.md`, `reqtests.md`.
- I3 `tree.md`, `plan.md`, tự chia sprint theo giới hạn → **người dùng duyệt**.
- I4 Executor có sandbox (nhánh git, venv, không mạng, timeout).
- I5 Test dữ liệu mock, chạy server, test API bằng `httpx`.
- I6 Review và báo cáo.

**Khác trong v2:** giao diện app local (Tauri hoặc web local — quyết định khi bàn frontend), adapter MCP, kênh email/Telegram, Rust cho tiến trình nền hoặc lập chỉ mục **chỉ khi số đo từ v1 cho thấy cần**, domain pack mới.

## 4. v3 — hướng dẫn

- Hoàn thiện chất lượng AI: mở rộng golden set, tinh chỉnh prompt/rule, đánh giá lại model.
- Chuẩn bị public: tài khoản, lưu trữ (thay lớp `Storage`), bảo mật, thanh toán, quan sát hệ thống.
- **Rà soát pháp lý dữ liệu và điều khoản các nguồn** trước khi phục vụ công khai; tuyên bố "không phải tư vấn pháp lý" rõ ràng.
- Bản web dùng lại lõi qua cùng API.

## 5. Prompt mẫu giao cho AI coder (mỗi sprint)

```
Bạn là lập trình viên của dự án AgentForge Research.
Trước khi làm:
1. Đọc INDEX trong docs/core-docs.md và mục "Sprint N" trong docs/plan.md.
2. Chỉ mở các section core-docs được liệt kê trong sprint (không đọc cả repo).
Nhiệm vụ: thực hiện các task của Sprint N, tối đa 5 task, 8 tệp thay đổi.
Ràng buộc: tuân thủ §16 của core-docs. Không đoán API ngoài; nếu thiếu spike thì dừng và hỏi.
Khi xong: chạy pytest, chạy server, test API theo acceptance, rồi tick checklist trong plan.md,
cập nhật CHANGELOG.md và core-docs.md nếu có đổi contract. Báo cáo: đã làm gì, test gì, còn mở gì.
```

## 6. Theo dõi rủi ro theo sprint

| Rủi ro | Thời điểm kiểm | Dấu hiệu | Hành động |
|---|---|---|---|
| Model local yếu tiếng Việt pháp lý | S0.4, S8 | Chất lượng kém trên 10 câu mẫu | Dùng model free cloud cho bước tổng hợp; ghi vào `models.yaml` |
| Không truy cập hợp pháp vbpl.vn | S0.3 | Điều khoản cấm hoặc không có API | `local_files` là đường chính |
| API nguồn đổi hoặc giới hạn | S3 | Lỗi 4xx/5xx, rate limit | Cache mạnh, backoff, fixture cho test |
| Verifier tầng 3 sai | S4, S8 | Nhãn không khớp kiểm tay | Giữ chỉ là nhãn; tăng lấy mẫu kiểm tay |
| Quota free cạn | Mọi sprint | Fallback liên tục | Ngân sách theo lần chạy, ưu tiên `free-local` |
| Mở rộng phạm vi | Mọi sprint | Task vượt giới hạn | Tách sprint; đẩy sang v2 |

## 7. Việc cần người dùng quyết

- [ ] **Q1** Xác nhận v1 chỉ làm luật VN–EU (giả định A1).
- [ ] **Q2** Tên sản phẩm chính thức và giấy phép mã nguồn.
- [ ] **Q3** Máy thử nghiệm mục tiêu cho Sprint 0 (cấu hình thực tế, hệ điều hành).
- [ ] **Q4** Danh sách 5–10 chủ đề nghiên cứu thật để viết golden set và thử bản tin hằng ngày.
- [ ] **Q5** Thời điểm bàn giao diện (trước hay sau Sprint 5).

## 8. Nhật ký thay đổi tài liệu

| Ngày | Thay đổi |
|---|---|
| 2026-12-23 | Bản đầu tiên (0.1) |

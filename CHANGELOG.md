# Nhật ký thay đổi

## 2027-01-02 · Sprint 4 · Kiểm duyệt trích dẫn

- Thêm `verify_and_write` trong `agentforge.verify.report`. Verifier đối chiếu định danh với connector, dùng một bản nguồn cho mỗi lượt kiểm tra và giới hạn đối chiếu trong locator đã dẫn. Ghi báo cáo có nhãn, nguồn, vị trí, ghi chú, ID quy tắc và tổng hợp trước khi ghi bản giao.
- Làm rõ §6.2–6.3. Quote sai tại locator có thật vẫn là `FABRICATED` và bị loại khỏi `final.md`. Báo cáo giữ nhận định bị loại. Log chỉ ghi số thứ tự và ID quy tắc. Lỗi truy cập tạm thời mang nhãn `UNVERIFIED` kèm cảnh báo.
- Thêm RapidFuzz để lấy điểm và vùng khớp gần đúng ở ngưỡng 95. Kiểm tra riêng số, phủ định và nội dung nối thêm theo quyết định Sprint 4.
- Tầng 3 dùng `OllamaProvider` với URL loopback và model do bên gọi cấu hình theo [S0.4](docs/spikes/ollama.md). Khi không có provider, không lấy mẫu hoặc model không kết luận được, nhận định cần tầng 3 giữ nhãn `UNVERIFIED`.
- 76 test đạt, coverage toàn dự án 97% ở lần chạy cuối. Loại đủ 10 ca bịa ở cả ba mức effort. Đã thử Uvicorn, API run và Verifier trên cùng vault tạm với MockProvider. Giữ nguyên API HTTP và schema SQLite.

## 2026-12-29 · Sprint 3 · Connector và bộ nhớ đệm nguồn

- Triển khai giao diện Python theo §11. `SourceCache` giữ bản gốc tại `vault/sources/<sha256>`, lưu xuất xứ và thời điểm lấy trong `refs/`, kiểm tra hash trước khi dựng lại locator từ cache. Mỗi locator trỏ tới `text[start:end]`. Nhãn trùng hoặc rỗng không dùng để xác nhận trích dẫn.
- `LocalFilesConnector` tìm theo tên tệp trong thư mục người dùng chọn. PDF dùng số trang gốc như `page:2`, DOCX và Markdown dùng `paragraph:1`. Hỗ trợ tiêu đề tiếng Việt như `Điều 5 khoản 1 điểm a`. Chưa có OCR cho PDF ảnh.
- `EurLexConnector` tra CELEX qua SPARQL, lấy XHTML từ Cellar bằng HTTPS với `language` là `eng` hoặc `fra`. Đặt endpoint tại `config/connectors.yaml`. Giới hạn số lần thử lại khi gặp 429/503 và tôn trọng `Retry-After`. Chưa xác minh phiên bản hợp nhất và hiệu lực. Hoãn Scholar và bỏ truy cập tự động vbpl.vn theo [ADR-09](docs/decisions/ADR-09-sprint-0.md).
- Thêm `pypdf` để trích chữ theo trang, `defusedxml` để đọc XML của DOCX và XHTML an toàn hơn. Chuyển `httpx` từ nhóm test sang phụ thuộc chạy cho Cellar. Giữ nguyên API cục bộ, schema, artifact, cấu hình nguồn của pipeline và Verifier.
- 47 test đạt, coverage 97%. Kiểm tra hai bản thật của CELEX `32016R0679` với cache trong vault tạm và đọc lại ngoại tuyến. Uvicorn và HTTPX đã kiểm tra sức khỏe, xác thực, tạo và đọc run, duyệt, từ chối và chặn quyết định lặp.

## 2026-12-29 · Sprint 2 · Lập kế hoạch và duyệt nội bộ

- Thêm `MockProvider` và engine chạy bước 1–4 khi server bật `AGENTFORGE_PROVIDER=mock`. Giữ luồng tạo run rỗng của S1 khi chưa chọn provider. Không phát sinh kết nối model, connector hay chi phí bên ngoài.
- Ghi bốn artifact theo schema hiện có. Brief có tối đa ba câu hỏi, scope ưu tiên quy tắc G/L trước sở thích U. Router đọc `config/effort.yaml` và đặt tier, giới hạn lượt gọi cho từng bước. `low` dùng kế hoạch tự động.
- Thêm cổng duyệt `POST /runs/{id}/approve` cho plan. Kiểm tra Bearer token, phiên bản tệp và trạng thái trong giao dịch SQLite. Cập nhật §4.5, §12, ADR-10 và [trạng thái sprint](docs/MultiAgent/codebase/sprint-status.md).
- Nghiệm thu trên 30 test, coverage 97%. Đã thử cả ba mức effort qua Uvicorn, khởi động lại khi chờ duyệt, gửi hai yêu cầu duyệt đồng thời và thử từ chối riêng. Không có thay đổi schema SQLite hoặc phụ thuộc mới.

## 2026-12-29 · Sprint 0 · Thử nghiệm nguồn và model

- Hoàn thành [bốn báo cáo và ADR-09](docs/decisions/ADR-09-sprint-0.md). Cập nhật §9, §11 và §18. Giữ nguyên contract và cấu hình chạy.
- Tra CELEX `32016R0679` và kiểm tra Điều 5 khoản 1 điểm a trong hai bản XHTML từ Cellar. Chọn `local_files` làm đường chính cho Việt Nam. Hoãn Semantic Scholar không khóa (429) và truy cập tự động vbpl.vn (403, điều khoản riêng chưa xác minh).
- So sánh ba model Ollama trên CPU với 10 câu tiếng Việt mỗi model. Chọn `qwen3:1.7b` cho cả hai tier khi tích hợp, có kiểm tra. Lần làm nóng GPU hết thời gian chờ.
- Giữ ngưỡng quote match 95 theo §6.3. Ghi nhận các trường hợp sai thời hạn và đảo nghĩa vẫn vượt ngưỡng để kiểm tra ở S4.
- Kiểm thử hồi quy đạt 21 test, coverage 98%. Uvicorn, HTTPX và CLI đã tạo, đọc chéo hai run trong vault tạm. SQLite đạt kiểm tra toàn vẹn và khóa ngoại.

## 2026-12-29 · Sprint 1 · Nền tảng cục bộ

- Kiểm tra lại khung S1.1 và giữ lệnh `agentforge init-vault`. Hoàn tất S1.2–S1.5 theo §4, §7 và §12.
- Dùng Pydantic để kiểm tra dữ liệu và PyYAML để đọc, ghi `brief.md`, `scope.md`, `plan.md` có YAML front matter và `run.yaml`. Ghi qua tệp tạm rồi thay thế nguyên tử.
- Thêm giao diện `Storage`, migration SQLite có checksum, WAL, khóa ngoại và FTS5 giữ dấu tiếng Việt. Mỗi run tạo thư mục trống `vault/runs/<id>/` và một bản ghi `queued` trong `vault/.index/agentforge.db`. Prompt gốc chỉ lưu ở `runs.user_prompt`.
- FastAPI cung cấp `GET /health`, `POST /runs` và `GET /runs/{id}`. Đặt biến môi trường `AGENTFORGE_TOKEN` trước khi chạy `uvicorn agentforge.api.app:app --host 127.0.0.1`. Hai route run yêu cầu Bearer token. CLI dùng chung vault tại thư mục làm việc qua `agentforge health`, `agentforge runs create --prompt "..."` và `agentforge runs get <id>`.
- Mặc định dùng `medium`, `generic` và profile `free`. Sprint 1 chưa gọi model hoặc connector. Chờ spike S0 trước khi tích hợp. Hoãn `free-local`, trường `profile` trong POST và các phần mở rộng `[EXT]`.
- Nghiệm thu trên Python 3.10.11 với 21 test đạt. Dùng HTTPX kiểm thử API, chạy Uvicorn và CLI thật trên vault tạm, đối chiếu hai thư mục với hai bản ghi DB và kiểm tra khóa ngoại, tính toàn vẹn SQLite.

## 2026-12-23 · S1.1 · Khung dự án

- Tạo cấu trúc `src/agentforge/` từ đầu tại MultiAgent theo `docs/core-docs.md` §3, kèm `storage/migrations/` theo ERD §6.
- Thêm cấu hình mẫu cho bảy bước, năm agent, ba mức effort, các profile, ba lĩnh vực luật và quy tắc G/L. Chưa chọn model hoặc bật kết nối nguồn ngoài.
- Thêm `agentforge init-vault` để khởi tạo cây dữ liệu theo §8.1 và §10, giữ nguyên ghi chú sẵn có.
- Loại dữ liệu trong `/vault/`, cache Python và trạng thái giao diện Obsidian khỏi Git.
- Thêm [mục lục Obsidian](docs/MultiAgent/INDEX.md) và [báo cáo kiểm tra](docs/reviews/s1-1.md). Giữ nguyên checklist trong `docs/plan.md` theo yêu cầu.

S1.1 chỉ bao gồm cây dự án. Các thử nghiệm S0 và chức năng S1.2–S1.5 chưa được nghiệm thu.

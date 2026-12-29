# ADR-09 · Nguồn dữ liệu, model và ngưỡng kiểm tra v1

**Chốt cho Sprint 0 · 29/12/2026**. Mục tiêu là chọn đường triển khai có bằng chứng. Không thay đổi giao diện connector, schema, profile của `run.yaml` hoặc thuật toán §6.3.

## Phạm vi nguồn

| Nguồn | Quyết định v1 | Căn cứ và giới hạn |
|---|---|---|
| `local_files` | Đường chính cho Việt Nam, dự phòng cho EU | Tệp người dùng có quyền cung cấp. Cần triển khai và kiểm tra locator ở S3.2. |
| [`eurlex`](../spikes/eurlex.md) | GO-có-điều-kiện | Cellar tra được CELEX, REST trả XHTML Anh và Pháp. S3.3 ưu tiên đường này, kiểm tra phiên bản và hiệu lực riêng. |
| [`scholar`](../spikes/scholar.md) | NO-GO không khóa | Ba phản hồi 429. Chỉ xét lại khi kiểm chứng được kết quả thật có DOI và abstract cùng điều kiện sử dụng. |
| [`vbpl`](../spikes/vbpl.md) | NO-GO tự động | Trang trả 403, chưa xác nhận điều khoản riêng và API dùng được. Không triển khai thu thập tự động. |

S3 không tự bật các nguồn chỉ vì có tên trong cấu hình mẫu. Với nguồn NO-GO, ghi lý do hoãn trước khi lập kế hoạch tích hợp. Không tự chuyển truy vấn hay tài liệu riêng sang nhà cung cấp khác.

## Chọn model

Chọn **`qwen3:1.7b` cho cả `fast` và `smart`** ở lần tích hợp Ollama cục bộ đầu tiên. Hai tier vẫn là hai lựa chọn logic theo từng bước. Tạm dùng một model để tránh đổi model giữa các bước trên máy 8 GB. Chỉ nạp một model tại một thời điểm.

- Qwen3 1.7B đạt 7/10, trả lời đúng câu thiếu dữ kiện. RAM đỉnh quan sát 1383 MiB và trung vị 3,20 giây/yêu cầu sau làm nóng. Vẫn có lỗi ở mốc hiệu lực và nghĩa vụ nên không dùng để tự xác minh kết luận.
- Qwen2.5 1.5B đạt 6/10, tiết kiệm khoảng 349 MiB nhưng trung vị 3,38 giây và tự thêm tên luật.
- Qwen3 0.6B nhanh nhất với 22,23 token/s, trung vị 1,14 giây. Chỉ đạt 3/10 và tự đặt mức phạt. Không chọn làm mặc định cho bước pháp lý kể cả ở mức effort thấp.

[Phép đo trên máy đích](../spikes/ollama.md) chỉ bao gồm đọc hiểu tình huống giả định, chưa đo tóm tắt tài liệu dài hoặc đánh giá dẫn nguồn. Đây là lựa chọn thiết kế cho router S2. Khi nối provider, đọc model từ `config/models.yaml` và kiểm tra model thực sự có mặt. Chưa ghi cấu hình runtime hay mở kết nối cloud ở S0. Giữ nguyên các cổng duyệt và Verifier.

## Ngưỡng quote match

Giữ mặc định **95/100** theo §6.3 cho nhánh gần đúng, kèm ghi chú khi đạt. Chưa đủ dữ liệu để hiệu chỉnh. Điểm số này khác tỷ lệ trích dẫn đúng trên toàn bộ bộ kiểm thử.

Thử riêng RapidFuzz 3.14.5 trên câu giả định “Bên A phải nộp hồ sơ trong 15 ngày kể từ ngày nhận thông báo.” Chuẩn hóa NFC, `casefold`, dấu nháy, gạch ngang và khoảng trắng, giữ dấu tiếng Việt. Kiểm tra chuỗi con trước khi gọi `fuzz.partial_ratio(quote, source)`. Bảng ghi cả điểm đối chiếu cho hai cặp khớp trực tiếp.

| Thay đổi trên câu trích | Điểm | Kết quả theo §6.3 |
|---|---:|---|
| Viết hoa và nhân đôi khoảng trắng | 100 | Khớp trực tiếp |
| Đưa về Unicode NFD trước khi chuẩn hóa | 100 | Khớp trực tiếp |
| `hồ sơ` → `hô sơ` | 98,361 | Gần đúng |
| `15` → `16` | 98,361 | Gần đúng, sai thời hạn |
| `phải` → `không phải` | 95,798 | Gần đúng, đảo nghĩa |
| `phải nộp hồ sơ` → `được phép rút đơn` | 83,478 | Không khớp |

Hai cặp thay đổi một chữ số và một dấu có cùng điểm. Tăng ngưỡng đơn thuần không phân biệt được chúng. Thử thêm câu trích `phải nộp hồ sơ` trong nguồn `không phải nộp hồ sơ` cũng qua nhánh chuỗi con. Cần đưa sai số, phủ định và cắt mất ngữ cảnh vào golden set S4. Trước khi thay đổi quy tắc chấp nhận, đo sai dương, sai âm và ghi quyết định riêng. Không dùng điểm khớp chữ để suy ra nhận định được nguồn hỗ trợ.

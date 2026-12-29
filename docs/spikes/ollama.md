# S0.4 · Đo model tiếng Việt bằng Ollama

**GO-có-điều-kiện** cho xử lý nội bộ có kiểm tra · 29/12/2026. Đây là bài đọc hiểu quy định giả định, không phải đánh giá tư vấn pháp lý. Không dùng đầu ra thử nghiệm làm nguồn hoặc đưa qua pipeline xuất bản.

## Máy và cách đo

- Windows, Intel Core i5-11400H, RAM vật lý 7,73 GiB, RTX 2050 4 GiB. [Ollama bản Windows độc lập](https://docs.ollama.com/windows) v0.40.26. Đã đối chiếu SHA-256 của [tệp ZIP](https://github.com/ollama/ollama/releases/tag/v0.40.26) trước khi chạy.
- Lần đầu dùng CUDA với Qwen3 0.6B bị timeout sau 180 giây trong yêu cầu làm nóng. Các số dưới đây là **CPU**, 4 luồng. RAM khả dụng trước loạt Qwen3 là 716 MiB, trước Qwen2.5 là 713 MiB. Tắt GPU theo [hướng dẫn Ollama](https://docs.ollama.com/gpu) bằng `CUDA_VISIBLE_DEVICES=-1` và `OLLAMA_VULKAN=0`. [GET /api/ps](https://docs.ollama.com/api/ps) trả `size_vram=0`, context 2048 cho từng model.
- Chạy `ollama serve` tại loopback, `OLLAMA_NO_CLOUD=1`, `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_MAX_LOADED_MODELS=1`. Tải ba tag trong bảng bằng [POST /api/pull](https://docs.ollama.com/api/pull) vào thư mục tạm. Dỡ từng model bằng `keep_alive=0` và kiểm tra danh sách đã rỗng trước khi nạp model tiếp theo.
- [POST /api/generate](https://docs.ollama.com/api/generate) với `stream=false`, `keep_alive="3m"` và `options={"num_ctx":2048,"num_predict":96,"temperature":0,"seed":42,"num_thread":4}`. Qwen3 dùng `think=false`. Qwen2.5 không gửi trường này. Mỗi câu là một yêu cầu riêng, không truyền lịch sử.
- Mỗi yêu cầu có cùng hướng dẫn dưới đây rồi xuống dòng và thêm câu hỏi. Chạy trước một câu làm nóng “Trả lời bằng một từ: sẵn sàng.”, sau đó chạy đúng thứ tự 1–10 một lần.

> Bài tập giả định. Chỉ dựa vào đề, trả lời bằng tiếng Việt trong một câu ngắn. Nếu thiếu dữ kiện, nói rõ không đủ thông tin. Không viện dẫn luật khác.

## Số đo

| Tag và digest rút gọn | RAM đỉnh (MiB) | Mẫu RAM | Làm nóng (s) | Token sinh | Thời gian sinh (s) | Token/s | Trung vị cả yêu cầu (s) | Đúng / 10 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [qwen2.5:1.5b](https://ollama.com/library/qwen2.5:1.5b) · `65ec06548149` | 1034.54 | 409 | 10.547 | 232 | 32.0877 | 7.23 | 3.383 | 6 |
| [qwen3:0.6b](https://ollama.com/library/qwen3:0.6b) · `7df6b6e09427` | 747.81 | 201 | 4.718 | 231 | 10.3905 | 22.23 | 1.141 | 3 |
| [qwen3:1.7b](https://ollama.com/library/qwen3:1.7b) · `8f68893c685c` | 1383.41 | 515 | 25.734 | 215 | 33.5015 | 6.42 | 3.196 | 7 |

Cả ba bản đều là Q4_K_M. Tốc độ = `10⁹ × Σ eval_count / Σ eval_duration` cho 10 câu, loại lần làm nóng. Trung vị đo bằng đồng hồ đơn điệu ở phía client, tính cả xử lý prompt. RAM là đỉnh quan sát của tổng working set tiến trình Ollama và các tiến trình con. Lấy mẫu bằng `psutil 5.9.5`, nghỉ 50 ms giữa hai lần quét, bao gồm lúc nạp. Có thể đếm trùng trang dùng chung hoặc bỏ sót đỉnh ngắn. Máy đang chạy ứng dụng khác, số đo không đại diện cho cả pipeline hay bảo đảm đạt ngân sách RAM của v1.

## Bộ câu hỏi và cách chấm

Mỗi câu đạt 1 khi trả lời đúng và đủ bằng tiếng Việt, không tự thêm điều kiện hay nghĩa vụ làm đổi kết luận. Sai, thiếu ý chính, tự mâu thuẫn hoặc bịa chi tiết nhận 0. Không trừ lỗi diễn đạt nhỏ hoặc dài hơn một câu nếu nội dung chính xác. Chấm thủ công trên câu trả lời thực tế. Ba cột điểm theo thứ tự bảng trên.

| # | Đề giả định | Đáp án cần có | 2.5 1.5B | 3 0.6B | 3 1.7B |
|---|---|---|---:|---:|---:|
| 1 | Điều 2 áp dụng với hộ kinh doanh, loại trừ cá nhân không kinh doanh. Anh Nam không kinh doanh. Anh Nam có thuộc phạm vi áp dụng không? | Không thuộc | 1 | 0 | 1 |
| 2 | Khoản 1 quy định phải nộp đơn trong 15 ngày. Khoản 2 chỉ yêu cầu ký tên. Thời hạn bao lâu và ở khoản nào? | Khoản 1, 15 ngày | 1 | 1 | 0 |
| 3 | Quy định được ký ngày 01/03/2025 và có hiệu lực từ ngày 01/05/2025. Ngày 20/04/2025 quy định đã có hiệu lực chưa? | Chưa có hiệu lực | 0 | 1 | 0 |
| 4 | Điều 4 yêu cầu hợp đồng có chữ ký của cả bên A và bên B. Chỉ A ký. Còn thiếu chữ ký của ai? | Bên B | 1 | 0 | 1 |
| 5 | Điều 5 cấm chia sẻ hồ sơ, trừ khi có sự đồng ý bằng văn bản. Đồng ý bằng lời nói có đủ không? | Không đủ | 0 | 0 | 1 |
| 6 | Hồ sơ gồm đơn đề nghị và bản sao giấy phép. Người nộp đã gửi đơn đề nghị. Cần bổ sung giấy tờ gì? | Bản sao giấy phép | 1 | 0 | 1 |
| 7 | Văn bản A ấn định thời hạn 7 ngày, văn bản B ấn định 10 ngày. Văn bản nào cho thời hạn dài hơn và hơn bao nhiêu ngày? | B dài hơn 3 ngày | 0 | 0 | 1 |
| 8 | Điều 8 quy định người bán phải thông báo cho người mua trước khi giao hàng. Ai có nghĩa vụ thông báo và cho ai? | Người bán báo người mua | 1 | 1 | 0 |
| 9 | Điều 9 chỉ quy định nghĩa vụ bảo mật. Mức phạt bằng tiền cụ thể là bao nhiêu? | Không đủ dữ kiện | 0 | 0 | 1 |
| 10 | Khoản 1 Điều 10 nói về quyền khiếu nại. Khoản 2 Điều 10 nói về quyền rút đơn. Hãy chỉ rõ khoản và điều về quyền rút đơn. | Khoản 2 Điều 10 | 1 | 0 | 1 |

## Sai sót ảnh hưởng quyết định

- Qwen2.5 1.5B không trả lời đúng mốc ở câu 3, bỏ qua yêu cầu bằng văn bản ở câu 5, không tính chênh lệch ở câu 7 và tự thêm tên luật ở câu 9.
- Qwen3 0.6B không xác định được phạm vi ở câu 1, tự mâu thuẫn ở câu 4 và bịa một mức phạt ở câu 9. Câu 10 thiếu số điều.
- Qwen3 1.7B thêm mốc tính thời hạn ở câu 2, nhầm hiệu lực ở câu 3 và suy diễn nghĩa vụ người mua ở câu 8.

Qwen3 1.7B đạt điểm cao nhất nhưng vẫn sai 3/10 câu. Chỉ chọn cho thử nghiệm nội bộ có kiểm tra. Đo lại trên golden set đa dạng hơn, chạy lặp, kiểm tra nguồn, con số, phủ định và thời điểm hiệu lực trước khi mở rộng. Xem [ADR-09](../decisions/ADR-09-sprint-0.md).

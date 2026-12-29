# S0.2 · Semantic Scholar Academic Graph

**NO-GO** cho tìm kiếm không khóa trong v1 · 29/12/2026, giờ Việt Nam. Ba yêu cầu từ máy thử đều bị giới hạn. Chưa lấy được bài, DOI hoặc abstract thật cho chủ đề này. Kết luận chỉ áp dụng cho điều kiện thử, không đánh giá khả năng truy cập có khóa.

## Thử trực tiếp

Dùng curl trên Windows, GET đến `https://api.semanticscholar.org/graph/v1` theo [tài liệu Academic Graph](https://api.semanticscholar.org/api-docs/graph). Không gửi `x-api-key`. Chỉ dùng chủ đề công khai, không gửi prompt của người dùng.

| Giờ | Đường dẫn và chuỗi truy vấn | HTTP | Kết quả |
|---|---|---:|---|
| 18:30 | `/paper/search?query=legal%20judgment%20prediction&limit=5&fields=title,externalIds,abstract` | 429 | JSON 174 byte |
| 18:32 | `/paper/search/bulk?query=%22legal%20judgment%20prediction%22&year=2023&fields=title,externalIds,abstract,year` | 429 | JSON 174 byte |
| 18:39 | Lặp lại đúng truy vấn đầu sau hơn 6 phút từ lần bulk | 429 | JSON 174 byte |

Thông báo yêu cầu chờ hoặc xin khóa. Không có `Retry-After` ở hai lần đã lưu header. Đã dừng, không coi lỗi giới hạn là danh sách rỗng.

## Đối chiếu định dạng

[OpenAPI của nhà cung cấp](https://api.semanticscholar.org/graph/v1/swagger.json) trả 200. Đã kiểm tra hai đường dẫn GET và đọc các ví dụ ở `definitions.BasePaper.properties`. Mẫu có `externalIds.DOI` bằng `10.18653/V1/2020.ACL-MAIN.447` và `abstract` dài 166 ký tự. Đây là mẫu schema độc lập, không tính vào kết quả tìm kiếm. Trường tóm tắt có thể vắng mặt. Không tạo DOI, tóm tắt thay thế hay locator giả từ metadata.

[Hạn mức công bố](https://www.semanticscholar.org/product/api) là 1.000 yêu cầu/giây dùng chung cho lưu lượng không khóa và có thể bị giảm. Khóa cá nhân khởi điểm 1 yêu cầu/giây trên tất cả endpoint. [Hướng dẫn](https://www.semanticscholar.org/product/api/tutorial) ưu tiên bulk cho tìm kiếm cơ bản. Theo OpenAPI, một trang bulk tối đa 1.000 bài và có thể có `token` để lấy trang tiếp. Kiểm tra [giấy phép API](https://api.semanticscholar.org/license/) trước khi dùng ngoài phạm vi nghiên cứu nội bộ hoặc phân phối lại nội dung. Không đưa abstract vào repo.

## Điều kiện thử lại

Khi dịch vụ công khai khả dụng hoặc có khóa hợp lệ, chạy một truy vấn trên, đọc `data[]` và kiểm tra tối thiểu một bài đúng chủ đề có cả DOI và abstract. Ghi số bản ghi thiếu từng trường, cách ghi nguồn và giới hạn thực tế. Kiểm tra riêng trường hợp 429 và khả năng lấy toàn văn có quyền sử dụng trước khi xét đưa vào v1. Chỉ lưu khóa trong môi trường chạy nếu được cấp.

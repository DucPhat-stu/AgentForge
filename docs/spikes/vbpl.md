# S0.3 · Cơ sở dữ liệu quốc gia về pháp luật

**NO-GO** cho connector tự động `vbpl` · 29/12/2026. Chọn `local_files` làm đường chính cho nguồn Việt Nam. Chưa xác nhận điều khoản riêng của website, quyền truy cập máy hoặc giao diện API công khai. Kết quả HTTP không tự nó quyết định quyền sử dụng.

## Điều kiện sử dụng đã đối chiếu

- Đọc Điều 18–19 [Nghị định 52/2015/NĐ-CP](https://vanban.chinhphu.vn/default.aspx?docid=180104&pageid=27160) về khai thác văn bản trên CSDL. [Bản Công báo, trang 26](https://congbao.chinhphu.vn/tai-ve-van-ban-so-52-2015-nd-cp-12680-8104?format=pdf#page=8) nêu việc khai thác miễn phí và trách nhiệm tuân thủ quy định sử dụng thông tin. Cần kiểm tra văn bản sửa đổi, thay thế và quy chế đang áp dụng khi mở lại tích hợp.
- Đọc [Quy chế kèm Quyết định 35/2026/QĐ-TTg](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/7/35-2026-ttg.signed.pdf#page=7), Điều 4, 5, 11 và 12. Quy chế áp dụng cho Cổng Pháp luật quốc gia. Điều 11 dẫn về quy chế từng hợp phần. Điều 12 quy định phạm vi khai thác, ngoại lệ thu phí, mục đích hợp pháp và trách nhiệm khi đăng lại. Không coi quy định chung này là giấy phép tự động tải dữ liệu từ `vbpl.vn`.
- [Bộ Tư pháp](https://moj.gov.vn/portal/tin-tuc/chi-tiet/bo-tu-phap-ban-hanh-quy-che-noi-bo-quan-ly-van-hanh-khai-thac-cong-phap-luat-quoc-gia-tn77qs24cb.html) mô tả CSDL là một hợp phần của Cổng. Chưa tìm thấy tài liệu xác nhận API công cộng cho tác vụ này.

## Thử truy cập và kiểm chứng dữ liệu

GET công khai bằng curl trên Windows, không đăng nhập, không dùng cookie. Kiểm tra mã HTTP và nội dung trước khi phân tích. Đã dừng tại trang lỗi, không thử vượt kiểm soát truy cập.

| Đích | HTTP | Quan sát |
|---|---:|---|
| `https://vbpl.vn/robots.txt` | 403 | 1625 byte HTML, không có nội dung robots để phân tích |
| `https://vbpl.vn/` | 403 | 1615 byte HTML, không đọc được liên kết điều khoản riêng |
| `https://phapluat.gov.vn/` | 403 | 1623 byte HTML, không có giao diện tra cứu trong phản hồi |

Không lấy được bản toàn văn, khoản, ngày hiệu lực hoặc trạng thái từ chính `vbpl.vn`. Để đối chiếu thủ công, [trang văn bản Chính phủ](https://vanban.chinhphu.vn/?docid=218868&pageid=27160) ghi ngày có hiệu lực 01/09/2026 cho Quyết định 35/2026/QĐ-TTg. Đã tải PDF ký số 478146 byte, 11 trang, và đọc được khoản 1 Điều 12 **của Quy chế kèm theo** ở trang PDF 7. Không gán locator đó cho phần quyết định. Đây là phép kiểm tra trên nguồn khác và chưa chứng minh hiệu lực hiện tại hay khả năng trích xuất tự động.

## Điều kiện mở lại

1. Có điều khoản áp dụng trực tiếp hoặc xác nhận của đơn vị vận hành về cách kết nối, tần suất, lưu bản sao và ghi nguồn.
2. Có tài liệu chính thức và quyền truy cập phù hợp cho cách lấy dữ liệu đã chọn.
3. Thử một văn bản thật, đối chiếu đúng phiên bản, điều, khoản, ngày bắt đầu và tình trạng hiệu lực với bản công bố. Thử cả locator sai và trường hợp thiếu metadata.

Trong thời gian chờ, dùng tệp do người dùng có quyền nạp. Lưu xuất xứ, ngày lấy, phiên bản và trang gốc để kiểm tra. Không suy ra trạng thái còn hiệu lực khi thiếu dữ liệu.

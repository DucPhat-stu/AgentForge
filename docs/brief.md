# BRIEF — AgentForge Research

> **Đọc file này đầu tiên (~2 phút).** Chi tiết kỹ thuật: `core-docs.md`. Kế hoạch và sprint: `plan.md`.
> Phiên bản tài liệu: 0.1 · Ngày: 2026-12-23 · Trạng thái: Draft chờ chốt các mục ở §9.

## 1. Một câu

Agent chạy **local** giúp nghiên cứu sinh **tìm nguồn, trích dẫn có kiểm chứng, tóm tắt, triển khai ý tưởng và lập dàn ý**; chạy được trên máy 8GB RAM bằng model miễn phí, nâng cấp lên model trả phí **chỉ bằng cấu hình**.

## 2. Vấn đề

- Công cụ tìm bài báo chung đã bão hòa (Elicit, Consensus, Undermind, Asta của Ai2). Nhiều công cụ dùng chung nguồn dữ liệu mở (OpenAlex, Semantic Scholar). **Không cạnh tranh ở đây.**
- AI pháp lý vẫn sai: nghiên cứu Stanford (2024) cho thấy công cụ của LexisNexis và Thomson Reuters vẫn sinh thông tin sai ở mức đáng kể, và **trích dẫn có thật vẫn có thể sai nghĩa**. Nhà cung cấp có phản bác, và nghiên cứu đã cũ, nhưng rủi ro là có thật.
- Luật Việt Nam: đã có nhiều công cụ tra cứu cho người dùng thường (AI Luật, Chat Luật, Theo Luật...). Qua khảo sát giới hạn, **chưa thấy công cụ nhắm vào nghiên cứu sinh** (so sánh, lịch sử sửa đổi, văn phong học thuật).
- Luật EU: dữ liệu mở (EUR-Lex/Cellar) và nhiều khối xây dựng mã nguồn mở, nhưng **thiếu cầu nối với luật Việt Nam**.

> Các nhận định về "khoảng trống" là suy luận từ một số lượt tìm kiếm, chưa phải khảo sát thị trường đầy đủ. Xem §9.

## 3. Người dùng mục tiêu

| | Mô tả |
|---|---|
| Chính (v1) | Nghiên cứu sinh luật: luật Việt Nam và luật EU |
| Phụ (v2) | Nghiên cứu sinh IT: AI engineer, cloud engineer |
| Máy | RAM 8GB, ổ cứng ~25GB trống, thường không có GPU rời |
| Ràng buộc | Ưu tiên miễn phí, dữ liệu nằm trên máy người dùng |

## 4. Giá trị cốt lõi

1. **Không nguồn bịa.** Mọi nguồn và trích dẫn được kiểm bằng **code**, không chỉ nhờ model.
2. **Mọi nhận định có nhãn xác minh** (xem `core-docs.md` §6).
3. **Local-first, free-first.** Nâng cấp model bằng đổi profile, không sửa code.
4. **Vault tri thức**: tài liệu dự án dạng đồ thị ghi chú, để model không phải đọc lại từ đầu, giảm quota và token.
5. **Lịch tự động**: ví dụ 7h sáng nhận một bài báo liên quan đề tài.

## 5. Phạm vi

> **Giả định A1 (chưa được người dùng xác nhận):** v1 chỉ làm nhánh nghiên cứu luật VN–EU; nhánh IT làm ở v2. Nếu đổi, cập nhật `plan.md`.

| Trong v1 | Ngoài v1 |
|---|---|
| Pipeline 7 bước (§6) | Nhánh IT (ERD, sinh code, sandbox) → v2 |
| Domain pack: luật VN, luật EU, so sánh VN–EU | Giao diện hoàn chỉnh → bàn riêng, làm sau |
| Truy xuất nguồn + bộ kiểm duyệt trích dẫn | Bản web/app công khai → sau v3 |
| Vault + context pack | Email/Telegram, thanh toán, tài khoản |
| Lịch tự động cơ bản (thông báo trong app) | Tư vấn pháp lý có tính ràng buộc (không bao giờ) |
| Bộ test vàng (golden set) ≥ 50 câu | Rust (chỉ khi đo được nhu cầu) |

Đầu ra hỗ trợ ở v1: **tóm tắt, dàn ý, triển khai ý tưởng, danh sách nguồn liên quan, bản tin định kỳ**.

## 6. Quy trình 7 bước (tóm tắt)

```
Prompt → 1 Brief → 2 Scope+Rules → 3 Plan(+lịch) → 4 Model/Effort
       → 5 Context Pack (vault) → 6 Thực thi → 7 Kiểm duyệt → Giao người dùng
                                       ↑____ sửa lỗi ____|
```

Mỗi bước tạo một tệp markdown để dừng/chạy tiếp được và bước sau không phải đọc lại hội thoại. Chi tiết: `core-docs.md` §4.

## 7. Nguyên tắc sản phẩm (không thương lượng)

- **NP-1** Không bịa nguồn. Không tìm thấy thì nói "không tìm thấy".
- **NP-2** Tách rõ *trích nguyên văn*, *diễn giải* và *phân tích của agent*.
- **NP-3** Không xác minh được thì gắn nhãn `UNVERIFIED`, không âm thầm bỏ và không giả vờ chắc chắn.
- **NP-4** Không đưa kết luận pháp lý ràng buộc. Luôn có tuyên bố "hỗ trợ nghiên cứu, không phải tư vấn pháp lý".
- **NP-5** Không chiều theo giả định sai của người dùng; nêu phản biện có dẫn nguồn.
- **NP-6** Dữ liệu người dùng ở lại máy khi dùng profile `free-local`. Khi dùng API cloud phải báo rõ gửi gì ra ngoài.

## 8. Chỉ số thành công v1

| Chỉ số | Ngưỡng |
|---|---|
| Nguồn bịa (fabricated) trên golden set | **0** |
| Nhận định có nhãn xác minh | 100% |
| Trích dẫn nguyên văn khớp nguồn (quote match) | ≥ 95% số trích dẫn được hiển thị |
| RAM tổng (app + model local) trên máy 8GB | ≤ 6GB |
| Lịch chạy đúng giờ hoặc chạy bù khi máy bật lại | Đạt trong kiểm thử |
| Thời gian pipeline chuẩn | Đo ở Sprint 9, đặt ngưỡng sau |

## 9. Rủi ro và câu hỏi mở

| # | Rủi ro / câu hỏi | Cách xử lý |
|---|---|---|
| R1 | Model 3–4B local yếu ở suy luận pháp lý tiếng Việt | Sprint 0 đo thực tế; dự phòng dùng model free trên cloud cho bước tổng hợp |
| R2 | Truy cập và **bản quyền** dữ liệu luật VN (vbpl.vn, CSDL thương mại) chưa kiểm tra | Spike ở Sprint 0 đọc điều khoản; phương án dự phòng: người dùng tự nạp file |
| R3 | API nguồn (EUR-Lex, Semantic Scholar) chưa được thử trong dự án này | Spike xác minh trước khi viết connector |
| R4 | Quota free tier hạn chế, đổi chính sách | Fallback chain + ngân sách theo lần chạy (đã có trong AgentForge) |
| R5 | Verifier cấp 3 (model kiểm tra nguồn có ủng hộ nhận định) có thể sai | Chỉ gắn nhãn, không coi là bằng chứng chắc chắn |
| R6 | Lịch chỉ chạy khi máy bật | Cơ chế chạy bù (catch-up), báo rõ cho người dùng |
| Q1 | Xác nhận giả định A1 (v1 chỉ luật) | Chờ người dùng |
| Q2 | Tên sản phẩm chính thức, giấy phép mã nguồn | Chờ người dùng |
| Q3 | Kênh gửi bản tin ngoài app (email, Telegram) | Hoãn tới v2 |
| Q4 | Thiết kế giao diện (nền kem, bố cục kiểu Google/Antigravity) | Bàn sau; backend chỉ cần API ổn định |

## 10. Đối thủ tham chiếu (để đối chiếu, không để sao chép)

- **Học thuật chung:** Elicit, Consensus, Undermind, SciSpace, Scite, Asta (mã nguồn mở).
- **Luật Việt Nam:** AI Luật (LuatVietnam), AI Công vụ, AI Tra Cứu Luật, Chat Luật, Theo Luật, Trợ lý Luật AI.
- **Luật EU:** Harvey (có nguồn EUR-Lex), EULEX.AI, EurLexGPT, LegalViz.EU, các MCP server EUR-Lex.
- **Cloud (v2):** Amazon Q Developer, Azure Copilot, Gemini Cloud Assist.
- Giá và tính năng đổi nhanh; mô tả tính năng lấy từ trang giới thiệu của nhà cung cấp, chưa có đánh giá độc lập.

## 11. Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Artifact | Tệp markdown do một bước pipeline tạo ra |
| Vault | Thư mục tri thức bền vững gồm các ghi chú liên kết |
| Context pack | Gói ngữ cảnh gọn (4–8k token) dựng cho từng bước |
| Domain pack | Gói cấu hình theo lĩnh vực: quy tắc, connector, prompt |
| Golden set | Bộ câu hỏi có đáp án và trích dẫn chuẩn để kiểm thử hồi quy |
| Tier | `fast`/`smart`: nhóm model xếp theo thứ tự ưu tiên trong cấu hình |
| Effort | Mức độ sâu của pipeline: `low`/`medium`/`high` |

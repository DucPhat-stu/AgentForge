# S0.1 · EUR-Lex và Cellar

**GO-có-điều-kiện** · 29/12/2026 · Windows, curl, Python 3.10.11. Dùng Cellar để tra CELEX và lấy bản XHTML theo ngôn ngữ. Phạm vi đã thử là bản công bố ban đầu của Quy định (EU) 2016/679. Chưa kiểm tra bản hợp nhất hoặc hiệu lực tại ngày người dùng yêu cầu.

## Truy vấn và kết quả

Gửi GET đến [SPARQL của Publications Office](https://publications.europa.eu/webapi/rdf/sparql) với tham số `query` chứa đoạn sau và `format=application/sparql-results+json`. URL-encode từng giá trị và đặt `Accept` cùng kiểu với `format`. Không cần khóa trong lần thử.

```sparql
PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT DISTINCT ?work WHERE {
  ?work cdm:resource_legal_id_celex "32016R0679"^^xsd:string .
} LIMIT 3
```

HTTP 200 trong 1,92 giây, 243 byte JSON, một `results.bindings`. Giá trị `work.value` là `http://publications.europa.eu/resource/cellar/3e485e15-11bd-11e6-ba9a-01aa75ed71a1`.

1. Dùng HTTPS cho URI trên. Theo [hướng dẫn REST của Cellar](https://op.europa.eu/en/web/cellar/cellar-data/publications), đặt `Accept: application/xhtml+xml` và `Accept-Language: eng` hoặc `fra`.
2. Phản hồi 303 có `Location`. Lần thử đầu theo chuyển hướng tiếng Anh nhận URL HTTP. Đã tải lại cả hai tệp qua HTTPS và kiểm tra nội dung. Khi triển khai chỉ chấp nhận tài nguyên thuộc đúng host qua HTTPS. Lấy URL từ phản hồi, không suy luận hậu tố từ mã ngôn ngữ.
3. Kiểm tra mã 200, kiểu MIME và phân tích XML. Đường [ELI trên giao diện EUR-Lex](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng) trả 202, 0 byte và yêu cầu xác minh. Không dùng phản hồi đó làm toàn văn.

| Bản | HTTP | Byte XHTML | Thời gian GET cuối | SHA-256 |
|---|---|---:|---:|---|
| [Anh](https://publications.europa.eu/resource/cellar/3e485e15-11bd-11e6-ba9a-01aa75ed71a1.0006.03/DOC_1) | 200 | 806864 | 1,97 s | `962539af03738bf552319ff4ce42d69e5f95a576307c4dfed7bf87e81b646b9d` |
| [Pháp](https://publications.europa.eu/resource/cellar/3e485e15-11bd-11e6-ba9a-01aa75ed71a1.0009.03/DOC_1) | 200 | 876858 | 1,81 s | `27a2248cf0cf7c79a3ec7eae30b6e871817230d9f577632fed915181642144c2` |

## Kiểm tra locator

Chạy `xml.etree.ElementTree.fromstring` trên từng bản. Cả hai có đủ 99 ID từ `art_1` đến `art_99`. Trong `art_5` có `005.001` và `005.002`. Khoản 1 có sáu bảng con. Ô đầu của hàng xác định điểm, ô thứ hai chứa nội dung. Nhãn tiếng Anh là `(a)`, tiếng Pháp là `a)`. So khớp nhãn trong đúng khoản, không lấy vị trí bảng làm số điểm.

```python
article = doc.find(".//*[@id='art_5']")
para = article.find("./*[@id='005.001']")
rows = para.findall("./{*}table/{*}tbody/{*}tr")
cells = [row.findall("./{*}td") for row in rows]
hits = [td for td in cells if "".join(td[0].itertext()).strip().strip("()") == "a"]
assert len(hits) == 1
text = " ".join("".join(hits[0][1].itertext()).split())
assert text.startswith(("processed lawfully", "traitées de manière licite"))
assert article.find("./*[@id='005.003']") is None
assert doc.find(".//*[@id='art_100']") is None
```

## Giới hạn và câu hỏi mở

[EUR-Lex](https://eur-lex.europa.eu/content/help/data-reuse/reuse-contents-eurlex-details.html?locale=en) phân biệt SPARQL cho metadata và REST cho tệp. PDF và Formex được mô tả nhưng chưa thử. Chưa thấy hạn mức yêu cầu/giây riêng cho hai giao diện này trong tài liệu đã đọc hoặc header trả về. Không suy ra hạn mức từ thời gian tải, cũng không áp quota của webservice khác.

S3 nên truy vấn nối tiếp, dùng cache, tôn trọng `Retry-After` và lùi thời gian khi nhận 429/503. Cần kiểm tra thêm văn bản không có XHTML, nhiều phiên bản, metadata hiệu lực và locator có cấu trúc khác. Chưa dùng một bản công bố để khẳng định luật đang có hiệu lực.

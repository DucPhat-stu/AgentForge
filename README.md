# AgentForge Research

Khung dự án Python cho công cụ nghiên cứu luật Việt Nam và EU chạy cục bộ.
Mốc **S1.1** đã có lệnh khởi tạo kho dữ liệu, cấu hình mẫu và kiểm thử.
Các mô-đun pipeline, API, truy xuất nguồn và kiểm chứng mới có mô tả trách nhiệm.

[Đọc mục tiêu](docs/brief.md) · [Kế hoạch](docs/plan.md) · [Đặc tả](docs/core-docs.md) · [Thiết kế hệ thống](docs/system-design/README.md) · [Ghi chú Obsidian](docs/MultiAgent/INDEX.md)

## Chạy từ thư mục gốc

Dùng Python 3.10 trở lên. Trên PowerShell, có thể khởi tạo kho mà không cần cài thư viện ngoài.

```powershell
$env:PYTHONPATH = "src"
python -m agentforge.cli init-vault
```

Lệnh tạo các thư mục và tệp Markdown còn thiếu trong `./vault/`, giữ nguyên nội dung đã có.
Chạy tại thư mục gốc dự án để dùng đúng kho. Thư mục này được loại khỏi Git.
Nếu thư mục gốc nằm trong OneDrive, hãy kiểm tra cài đặt đồng bộ trước khi lưu dữ liệu nhạy cảm.

Để cài CLI và chạy kiểm thử trong môi trường riêng trên Windows, dùng các lệnh sau từ gốc dự án.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[test]"
.\.venv\Scripts\agentforge.exe init-vault
.\.venv\Scripts\python.exe -m pytest -q
```

Bộ kiểm thử dùng pytest và PyYAML để kiểm tra cấu hình. Không cần model, khóa API hoặc kết nối dịch vụ bên ngoài khi chạy test.

## CI/CD

Workflow `.github/workflows/ci-cd.yml` chạy test và gửi coverage lên SonarCloud
trên pull request và khi push lên `main`. Chỉ push thành công lên `main` mới
build và đẩy image `ghcr.io/ducphat-stu/agentforge` lên GitHub Container Registry
với tag commit SHA và `latest`.

Trong repository GitHub, cấu hình Actions secret `SONAR_TOKEN` và hai Actions
variables `SONAR_ORGANIZATION`, `SONAR_PROJECT_KEY` theo đúng thông tin dự án
SonarCloud. Workflow dùng `GITHUB_TOKEN` để đăng nhập GHCR; bật quyền cho
GitHub Actions tạo và ghi package nếu repository yêu cầu.

Image chạy CLI `agentforge`; ví dụ khởi tạo vault trong thư mục hiện hành:

```powershell
docker run --rm -v "${PWD}:/workspace" ghcr.io/ducphat-stu/agentforge:latest init-vault
```

## Cây dự án

```text
MultiAgent/
├── pyproject.toml
├── config/
│   ├── agents.yaml, effort.yaml, models.yaml
│   ├── domains/         law_vn, law_eu, law_compare
│   └── rules/           global, law, law_vn, law_eu
├── src/agentforge/
│   ├── cli.py           lệnh init-vault
│   ├── core/            cấu hình, provider, thống kê, ngân sách
│   ├── pipeline/        engine và bảy bước nghiên cứu
│   ├── agents/          briefer, scoper, planner, retriever, writer
│   ├── connectors/      base, local_files, eurlex, scholar, vbpl
│   ├── verify/          quote_match, locators, support_check, report
│   ├── storage/         lớp lưu trữ và migrations/
│   ├── vault/           store, index, context_pack
│   ├── scheduler/       store, runner
│   └── api/             app.py, routes/
├── tests/               unit/, integration/, golden/
├── docs/
│   ├── MultiAgent/      vault Obsidian cho người phát triển
│   ├── system-design/   kiến trúc, dữ liệu, luồng và kiểm định
│   ├── spikes/          kết quả thử nghiệm Sprint 0
│   ├── decisions/       quyết định kiến trúc chi tiết
│   └── reviews/         báo cáo kiểm tra từng đợt
└── vault/               dữ liệu nghiên cứu cục bộ
    ├── INDEX.md
    ├── project/         mục tiêu, quy tắc, thuật ngữ, decisions/
    ├── profile/         style.md, topics/, schedules/
    ├── notes/
    ├── sources/
    ├── runs/
    └── .index/
```

## Tiếp tục phát triển

Mở thư mục `docs/MultiAgent` trong Obsidian và bắt đầu với **INDEX**.
[Tiến độ S1.1](docs/reviews/s1-1.md) được ghi riêng để giữ nguyên tài liệu ban đầu.

Trước khi thêm model hoặc truy cập nguồn ngoài, hoàn thành các thử nghiệm
[Sprint 0](docs/spikes/README.md). Danh sách model đang để trống.
Ba bộ cấu hình lĩnh vực chỉ khai báo `local_files`, phần đọc tệp dự kiến ở S3.2.
Các đề xuất `[EXT]` trong [ERD](docs/system-design/erd.md) còn chờ quyết định.

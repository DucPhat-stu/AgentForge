# Môi trường test API riêng với Postman

Bộ cấu hình này tương thích với **Postman Desktop v12 (Local View)** và **Collection Schema v3.0.0** (đã được đăng ký sẵn qua `.postman/resources.yaml`).

## Cấu trúc

```text
postman/
├── environments/
│   ├── local-test.environment.yaml   # Môi trường test riêng (http://127.0.0.1:8001)
│   └── local-dev.environment.yaml    # Môi trường dev (http://127.0.0.1:8000)
└── collections/
    └── AgentForge Research API/
        ├── Health Check.request.yaml
        ├── Runs/
        │   ├── Create Run (Default).request.yaml
        │   ├── Create Run (Law Compare High Effort).request.yaml
        │   └── Get Run By ID.request.yaml
        └── Validation & Auth/
            └── ... (các case 401, 404, 422)
```

## Cách chạy môi trường test riêng (không đụng `./vault/` chính)

1. Mở PowerShell tại thư mục gốc dự án và chạy:

```powershell
.\scripts\start-api-test.ps1
```

Script sẽ:
- Khởi động `uvicorn` trên `http://127.0.0.1:8001`.
- Dùng thư mục dữ liệu tách biệt `.api-test-env/vault/` (đã thêm vào `.gitignore`), hoàn toàn không đụng `./vault/`.
- Tự tạo hoặc đọc `AGENTFORGE_TOKEN` từ file `.env.api-test` (đã gitignore) và in token ra terminal.

2. Nếu muốn reset toàn bộ dữ liệu SQLite và thư mục run test trước khi chạy lại:

```powershell
.\scripts\start-api-test.ps1 -Reset
```

3. Trong **Postman Desktop**:
   - Mở workspace **Local View** trỏ vào thư mục gốc dự án `MultiAgent`.
   - Chọn environment **`Local Test (Isolated)`**.
   - Dán giá trị `Token` in ở bước 1 vào biến **`token`** (kiểu `secret`, không commit lên Git).
   - Chạy lần lượt **Health Check** → **Runs** (tạo run sẽ tự lưu `runId` vào biến môi trường) → **Get Run By ID**, hoặc chạy cả collection bằng **Collection Runner**.

## Lưu ý bảo mật & thiết kế

- Endpoint `/docs` và `/openapi.json` đang được tắt có chủ đích (`openapi_url=None` trong `src/agentforge/api/app.py`).
- Khi server không có biến môi trường `AGENTFORGE_TOKEN`, các endpoint `/runs` sẽ trả về `503 Service Unavailable`.
- Token test chỉ lưu ở `.env.api-test` (đã gitignore) và giá trị `token` trong YAML được để trống để tránh commit secret lên Git / cảnh báo SonarCloud.

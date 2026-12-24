# ui-ecommerce

Sạp: sàn bán hàng nhiều shop, dùng backend `ecommerce`.

## Chạy

1. Chạy backend: `npm run start:dev` trong `../ecommerce` (port 5005).
2. Tạo cấu hình: `cp .env.example .env.local`, rồi điền `API_KEY` (biến `apiKey` trong `../ecommerce/src/postman/ecommerce.postman_collection.json`).
3. `npm install`, `npm run dev`, mở http://localhost:5173.

## Deploy

`npm run build` tạo `dist/`. Web server cần hai rule:

- `/api/*`: bỏ tiền tố `/api`, thêm header `x-api-key`, chuyển sang backend.
- Đường dẫn khác không phải file: trả về `index.html`.

# ui-ecommerce

UI để test server backend `ecommerce`.

1. Chạy backend (`npm run start:dev` trong `../ecommerce`, port 5005).
2. Chạy UI: `npm install`, rồi `npm run dev`, mở http://localhost:5173.
3. Dán API key (biến `apiKey` trong `../ecommerce/src/postman/ecommerce.postman_collection.json`) vào ô `x-api-key`.

Vite chuyển tiếp `/api/*` sang backend và bỏ tiền tố `/api`. Backend ở địa chỉ khác: `API_URL=http://localhost:3000 npm run dev`.
Khi deploy bản build, web server phải có rule chuyển tiếp `/api` tương tự.

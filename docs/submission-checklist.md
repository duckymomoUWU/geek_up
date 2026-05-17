# Checklist Nộp Bài

## Mức Độ Đáp Ứng Yêu Cầu

- Customer-facing booking APIs: đã implement.
- Internal operation APIs: đã implement cho concert, voucher, và booking operations.
- System design documentation: có trong `docs/system-design.md`.
- Database design documentation: có trong `docs/database-design.md`.
- Source code structure: chia module NestJS cho health, concerts, vouchers, bookings, và Prisma.
- Coding guideline and convention: có trong `docs/coding-guideline.md`.
- Local setup instructions: có trong `README.md`.
- Unit test instructions: có trong `README.md`.
- Swagger/OpenAPI documentation: có tại `/docs` và `/api/docs`.
- Postman collection: có tại `postman/concert-ticket-booking.postman_collection.json`.
- Assumptions, done, not done, limitations: có trong `README.md` và `docs/assumptions-limitations.md`.
- Tài liệu tiếng Việt: có trong `docs/README.md`.

## Business Behavior Đã Implement

- Xem danh sách concert đã publish.
- Xem ticket category và available quantity.
- Tạo booking với idempotency key.
- Chống overselling bằng guarded PostgreSQL inventory update.
- Apply và hold voucher khi tạo booking.
- Chống voucher overuse bằng transaction checks.
- Giả lập payment.
- Cancel booking và release inventory.
- Expire booking chưa thanh toán và release inventory.
- Lưu booking status history.
- Admin có thể cập nhật trạng thái booking thủ công.

## Lệnh Kiểm Tra

- `npm run build`
- `npm test`

Hiện không có lint script trong `package.json`, nên không có lệnh lint để chạy.

## Hạn Chế Còn Lại

- Không có frontend.
- Không có payment gateway thật.
- Không có authentication hoặc authorization.
- Không có role-based admin permission model.
- Rate limiting và caching hiện tại là process-local.
- Redis được cài dependency nhưng không dùng làm durable business state.
- Chưa production-ready.

## Thứ Tự Review Gợi Ý Cho Evaluator

1. `README.md`
2. `docs/system-design.md`
3. `docs/database-design.md`
4. `docs/assumptions-limitations.md`
5. `prisma/schema.prisma`
6. `src/bookings/bookings.service.ts`
7. `src/vouchers/vouchers.service.ts`
8. `src/bookings/booking-expiration.service.ts`
9. `src/**/*.spec.ts`
10. `postman/concert-ticket-booking.postman_collection.json`

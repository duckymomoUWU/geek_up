
# Nền Tảng Đặt Vé Concert

Đây là dự án backend cho bài technical assessment: Concert Ticket Booking Platform.

link github: [https://github.com/duckymomoUWU/geek_up](https://github.com/duckymomoUWU/geek_up)

Dự án tập trung vào thiết kế backend, tính đúng đắn, cấu trúc code, database design, và tài liệu rõ ràng. Đây không phải là hệ thống production-ready.

## Tổng Quan Dự Án

Hệ thống cho phép khách hàng:

- Xem danh sách concert đã publish.
- Xem ticket categories và số vé còn lại.
- Tạo booking để giữ vé.
- Áp dụng voucher.
- Giả lập thanh toán.
- Hủy booking.
- Xem chi tiết booking.

Hệ thống cũng có admin APIs để:

- Tạo và publish concert.
- Tạo ticket category.
- Tạo và liệt kê voucher campaigns.
- Liệt kê bookings.
- Cập nhật trạng thái booking thủ công.

Mục tiêu quan trọng nhất là tránh các lỗi trong flash sale:

- Overselling: giữ hoặc bán nhiều vé hơn số lượng thật.
- Duplicate booking: tạo booking trùng do retry.
- Voucher abuse: dùng voucher quá giới hạn.

## Tech Stack

- Node.js
- TypeScript
- NestJS
- PostgreSQL
- Prisma ORM
- Redis dependency cho mở rộng sau này
- NestJS ScheduleModule cho booking expiration
- NestJS Throttler cho rate limiting đơn giản
- NestJS Cache Manager cho short in-memory cache
- Swagger/OpenAPI
- Jest
- Docker Compose

## Tính Năng Đã Implement

- Health check API.
- Customer concert listing APIs.
- Customer ticket category listing với `availableQuantity`.
- Admin concert creation và publish APIs.
- Admin ticket category creation API.
- Admin voucher creation và listing APIs.
- Customer booking creation API.
- Idempotency support cho booking creation.
- Inventory-safe reservation bằng PostgreSQL transaction.
- Voucher validation và voucher hold trong booking flow.
- Simulated booking payment.
- Booking cancellation với inventory và voucher release.
- Booking expiration job.
- Admin booking listing và manual status update APIs.
- Booking status history.
- Swagger documentation.
- Postman collection.
- Service tests cho các business rules quan trọng.

## Tính Năng Chưa Implement

- Frontend.
- Payment gateway thật.
- Authentication và authorization thật.
- User registration hoặc login.
- Role-based admin permissions.
- Email, SMS, notification.
- Production deployment configuration.
- Observability, alerting, monitoring đầy đủ.
- Redis-backed distributed rate limiting hoặc cache.

## Kiến Trúc Tổng Quan

```text
Client / Operation Dashboard
        |
        v
NestJS API Server
        |
        +--> PostgreSQL
        |
        +--> Redis dependency
        |
        +--> Scheduled booking expiration job
```

PostgreSQL là source of truth. Nghĩa là dữ liệu chính xác và bền vững của booking, inventory, voucher usage, và status history đều nằm trong PostgreSQL.

Redis hiện chỉ là dependency để chuẩn bị cho mở rộng sau này. Hệ thống hiện không dùng Redis để đảm bảo correctness.

Tài liệu liên quan:

- [System Design](docs/system-design.md)
- [Database Design](docs/database-design.md)
- [Assumptions and Limitations](docs/assumptions-limitations.md)
- [Coding Guideline](docs/coding-guideline.md)
- [Submission Summary](docs/submission-summary.md)
- [Submission Checklist](docs/submission-checklist.md)
- [Docs Index](docs/README.md)

## Database Design Tóm Tắt

Các bảng chính:

- `User`: thông tin customer dùng cho booking.
- `Concert`: thông tin concert và publish status.
- `TicketCategory`: loại vé, giá vé, và inventory counters.
- `Voucher`: rule của voucher campaign.
- `Booking`: thông tin giữ vé, số tiền, status, và idempotency key.
- `VoucherUsage`: ghi nhận user đã dùng voucher nào cho booking nào.
- `BookingStatusHistory`: lịch sử thay đổi trạng thái booking.

Các constraint quan trọng:

- `User.email` unique.
- `Voucher.code` unique.
- `Booking.userId + Booking.idempotencyKey` unique.
- `VoucherUsage.bookingId` unique.

Công thức vé còn lại:

```text
availableQuantity = totalQuantity - reservedQuantity - soldQuantity
```

## Booking Flow Tóm Tắt

1. Customer gọi `POST /bookings`.
2. API kiểm tra `userId + idempotencyKey`.
3. Nếu booking đã tồn tại với key đó, API trả về booking cũ.
4. API kiểm tra concert có status `PUBLISHED`.
5. API kiểm tra ticket category thuộc concert đó.
6. API reserve inventory trong PostgreSQL transaction.
7. Nếu có voucher code, voucher được validate và hold trong cùng transaction.
8. Booking được tạo với status `WAITING_FOR_PAYMENT`.
9. Booking hết hạn sau 15 phút nếu chưa pay hoặc cancel.

## Cách Hệ Thống Tránh Overselling

Overselling nghĩa là giữ hoặc bán nhiều vé hơn số lượng thật.

Hệ thống dùng PostgreSQL transaction và atomic guarded update:

```sql
UPDATE "TicketCategory"
SET "reservedQuantity" = "reservedQuantity" + requested_quantity
WHERE "id" = ticket_category_id
  AND ("totalQuantity" - "reservedQuantity" - "soldQuantity") >= requested_quantity
RETURNING *
```

Availability check và inventory update xảy ra trong cùng một database statement. PostgreSQL sẽ lock row đang update và kiểm tra lại điều kiện khi có concurrent requests.

Nếu hai người cùng cố giữ chiếc vé cuối cùng, chỉ một request thành công.

## Idempotency Key Ngăn Duplicate Booking Như Thế Nào

Idempotency key là key client gửi lên để đánh dấu một request tạo booking.

Database có unique constraint:

```text
userId + idempotencyKey
```

Nếu cùng user retry cùng request với cùng key, API trả về booking đã có thay vì tạo booking mới.

Cách này giúp tránh duplicate booking khi mạng lỗi, client retry, hoặc user bấm nhiều lần.

## Cách Kiểm Soát Voucher Abuse

Voucher abuse nghĩa là dùng voucher quá số lần cho phép hoặc cố lợi dụng concurrency.

Hệ thống kiểm tra:

- Voucher code tồn tại.
- Voucher có status `ACTIVE`.
- Thời gian hiện tại nằm trong `startsAt` và `endsAt`.
- `usedCount` chưa vượt `maxUsage`.
- User chưa vượt `maxUsagePerUser`.

Voucher hold chạy trong cùng transaction với booking creation.

Với concurrency:

- Campaign-wide usage dùng guarded database update.
- Per-user usage dùng PostgreSQL transaction-scoped advisory lock.

## Booking Expiration Hoạt Động Như Thế Nào

Booking có status `WAITING_FOR_PAYMENT` và có `expiresAt`.

Cron job chạy mỗi phút:

1. Tìm booking đã hết hạn.
2. Xử lý batch nhỏ.
3. Đổi status sang `EXPIRED` bằng guarded update.
4. Release reserved ticket quantity.
5. Release voucher usage nếu booking có voucher.
6. Tạo `BookingStatusHistory` với `changedBy = SYSTEM`.

Guarded update giúp tránh release inventory hai lần nếu booking đã được pay, cancel, hoặc expire bởi flow khác.

## Local Setup

Yêu cầu:

- Node.js 20 hoặc mới hơn.
- npm.
- Docker và Docker Compose.

Cài dependencies:

```bash
npm install
```

Tạo file `.env`:

```bash
cp .env.example .env
```

Trên PowerShell có thể dùng:

```powershell
Copy-Item .env.example .env
```

Chạy PostgreSQL và Redis:

```bash
docker compose up -d
```

Chạy migration:

```bash
npm run prisma:migrate
```

Generate Prisma client:

```bash
npm run prisma:generate
```

Seed dữ liệu local:

```bash
npm run prisma:seed
```

Start server:

```bash
npm run start:dev
```

API chạy tại:

```text
http://localhost:3000
```

## Environment Variables

Xem `.env.example`.

Biến quan trọng:

- `PORT`: port của API.
- `DATABASE_URL`: PostgreSQL connection string. Docker Compose hiện map PostgreSQL ra local port `5433` để tránh đụng các PostgreSQL container khác.
- `REDIS_URL`: Redis connection string cho các tính năng mở rộng sau này.
- `RATE_LIMIT_TTL_MS`: cửa sổ thời gian cho global rate limit.
- `RATE_LIMIT_DEFAULT_LIMIT`: số request tối đa trong global rate limit.
- `BOOKING_RATE_LIMIT_TTL_MS`: cửa sổ rate limit cho booking creation.
- `BOOKING_RATE_LIMIT_LIMIT`: số request tạo booking tối đa.
- `CONCERTS_CACHE_TTL_MS`: TTL cache ngắn cho concert read APIs.
- `CONCERTS_CACHE_MAX_ITEMS`: số entry tối đa trong in-memory cache.

## Cách Chạy Tests

Chạy test:

```bash
npm test
```

Build project:

```bash
npm run build
```

Chạy simulation concurrent booking:

```bash
npm run simulate:concurrent-bookings
```

Simulation cần PostgreSQL đang chạy và schema đã migrate.

## Swagger URL

Swagger có tại:

```text
http://localhost:3000/docs
http://localhost:3000/api/docs
```

## Postman Collection

Postman collection:

```text
postman/concert-ticket-booking.postman_collection.json
```

Collection dùng:

```text
baseUrl = http://localhost:3000
```

Seed IDs được generate nên không cố định.

Cách lấy IDs:

- Gọi `GET /concerts` để lấy `concertId`.
- Gọi `GET /concerts/:id/ticket-categories` để lấy `ticketCategoryId`.
- Dùng Prisma Studio hoặc SQL để lấy seeded `userId`.
- Sau khi tạo booking, copy `id` trả về vào `bookingId`.

## Dữ Liệu Seed Để Test

Seed tạo nhiều dữ liệu test:

- Users: Alice, Bob, Charlie, Dana.
- Concert thường để test happy path.
- Concert ít vé để test insufficient tickets.
- Scenario concert với các ticket categories cho pay, cancel, expire, paid, cancelled, sold out.
- Vouchers:
  - `FLASH10`: active percentage voucher.
  - `SAVE100K`: active fixed voucher.
  - `EXPIRED10`: expired voucher.
  - `INACTIVE10`: inactive voucher.
  - `LIMITED1`: voucher có `maxUsage = 1`.
  - `CANCELSEED`: voucher dùng cho cancel seed booking.

Bạn có thể xem IDs bằng:

```bash
npm run prisma:seed
```

hoặc gọi các API list trong Swagger/Postman.

## Scripts Quan Trọng

- `npm run start:dev`: chạy server local.
- `npm run build`: compile project.
- `npm test`: chạy Jest tests.
- `npm run prisma:migrate`: chạy Prisma migrations.
- `npm run prisma:generate`: generate Prisma client.
- `npm run prisma:seed`: seed dữ liệu local.
- `npm run simulate:concurrent-bookings`: mô phỏng nhiều booking requests cùng lúc với inventory giới hạn.

## Assumptions And Limitations

- Chỉ có backend.
- Không có frontend.
- Không có payment gateway thật.
- Payment được giả lập bằng `POST /bookings/:id/pay`.
- Chưa có authentication hoặc authorization thật.
- Admin APIs đại diện cho backend của Operation Dashboard.
- Rate limiting và caching hiện tại là process-local.
- Redis dependency có sẵn nhưng không phải source of truth.
- Hệ thống chưa production-ready.

## Future Improvements

- Thêm authentication và role-based authorization.
- Tích hợp payment provider thật.
- Thêm Redis-backed distributed rate limiting.
- Thêm Redis-backed distributed cache nếu chạy nhiều API instances.
- Thêm monitoring và alerting tốt hơn.
- Thêm end-to-end tests với test database thật.
- Thêm operation audit users thay vì chỉ dùng `OPERATOR` và `SYSTEM`.
- Thêm deployment configuration.

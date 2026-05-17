# Thiết Kế Hệ Thống

## Hiện Trạng Implement

Codebase hiện có NestJS backend scaffold, Swagger setup, DTO validation setup, Docker Compose cho PostgreSQL và Redis, Prisma schema và migration SQL, seed data, endpoint `GET /health`, basic concert APIs, voucher campaign admin APIs, core customer booking flow, internal booking operation APIs, và scheduled booking expiration job.

Authentication, authorization, real payment handling, và Redis-backed runtime flows chưa được implement. Tài liệu này mô tả backend design cho assessment.

## Architecture

Luồng tổng quan:

```text
Client / Operation Dashboard
        |
        v
API Server (NestJS)
        |
        +--> PostgreSQL
        |
        +--> Redis
        |
        +--> Background Worker
```

Client đại diện cho customer-facing API consumers. Operation Dashboard được đại diện bằng internal admin APIs, không có frontend trong repository này.

NestJS API server xử lý request validation, authorization boundary khi sau này có implement, booking orchestration, voucher validation, và API documentation. PostgreSQL lưu durable business state. Redis có thể hỗ trợ rate limiting, short-lived cache, và idempotency acceleration, nhưng không phải durable source of truth. Background workers xử lý booking expiration và các async operational jobs.

## PostgreSQL Là Source Of Truth

PostgreSQL là source of truth vì booking, inventory, voucher usage, và status transitions cần durable consistency. Các lỗi business quan trọng cần tránh là overselling tickets, double-applying vouchers, và duplicate bookings do retries.

PostgreSQL cung cấp transactions, constraints, indexes, và row-level locking. Đây là các công cụ chính để đảm bảo correctness trong booking flow. Redis hữu ích cho traffic shaping và short-lived coordination, nhưng dữ liệu Redis chỉ là supporting state. Nếu Redis mất dữ liệu, PostgreSQL vẫn phải bảo vệ inventory và voucher correctness.

## Chống Overselling

Ticket availability được biểu diễn bằng `TicketCategory.totalQuantity`, `reservedQuantity`, và `soldQuantity`.

Reservation flow hiện dùng atomic guarded update thay vì tách riêng `SELECT ... FOR UPDATE`:

1. Validate request.
2. Mở PostgreSQL transaction.
3. Validate quan hệ concert và ticket category.
4. Chạy một guarded inventory statement:

```sql
UPDATE "TicketCategory"
SET "reservedQuantity" = "reservedQuantity" + requested_quantity
WHERE "id" = ticket_category_id
  AND ("totalQuantity" - "reservedQuantity" - "soldQuantity") >= requested_quantity
RETURNING *
```

5. Nếu update không trả về row, fail với lỗi insufficient inventory.
6. Tạo booking và status history trong cùng transaction.
7. Commit transaction.

PostgreSQL lấy row update lock khi chạy `UPDATE` và kiểm tra lại `WHERE` condition trên row version hiện tại. Vì vậy concurrent requests cho cùng ticket category không thể cùng pass availability check trên dữ liệu cũ. Cách này giữ critical inventory section ngắn và tránh overselling.

## Idempotency Và Duplicate Bookings

Booking requests cần có idempotency key. Database có unique constraint trên `Booking.userId + Booking.idempotencyKey`, giúp ngăn cùng một user retry mà tạo nhiều booking.

Behavior mong muốn:

- Request đầu tiên với key mới tạo booking.
- Request lặp lại với cùng user và key trả về cùng logical booking result.
- Request lặp lại với cùng key nhưng payload khác nên bị reject hoặc xử lý rõ ràng.

Redis có thể được dùng sau này để cache in-flight hoặc recently completed idempotency results, nhưng database unique constraint là lớp bảo vệ cuối cùng.

## Kiểm Soát Voucher Abuse

Voucher abuse được kiểm soát bằng schema và transactional checks:

- `Voucher.code` là unique.
- `Voucher.status`, `startsAt`, và `endsAt` xác định campaign availability.
- `Voucher.maxUsage` và `usedCount` kiểm soát giới hạn toàn campaign.
- `Voucher.maxUsagePerUser` và `VoucherUsage` records kiểm soát usage theo user.
- `VoucherUsage.bookingId` là unique nên một booking chỉ có một voucher usage record.

Booking flow hiện tạo booking row và gọi voucher hold logic trong cùng Prisma transaction. Voucher service dùng PostgreSQL transaction-scoped advisory lock cho từng voucher/user pair để serialize per-user usage checks, sau đó dùng guarded atomic update với điều kiện `usedCount < maxUsage`. Voucher usage record và `usedCount` increment commit hoặc rollback cùng booking.

## Booking Expiration

Reservations có `expiresAt`. Nếu customer không hoàn tất payment-like step trước khi hết hạn, scheduled job sẽ expire booking.

Expiration flow hiện tại:

1. Tìm bookings có expirable status và `expiresAt <= now`.
2. Xử lý batch nhỏ mỗi phút.
3. Với từng booking, mở transaction.
4. Chạy guarded update từ `WAITING_FOR_PAYMENT` sang `EXPIRED`.
5. Nếu guarded update không trả về row, nghĩa là flow khác đã đổi booking, nên không release inventory hoặc voucher nữa.
6. Giảm `reservedQuantity` bằng guarded inventory update.
7. Release held voucher usage nếu có.
8. Tạo `BookingStatusHistory` với `changedBy = SYSTEM`.

Schema có `Booking.expiresAt` và index trên `Booking.status + Booking.expiresAt` cho job này. Xử lý từng booking trong transaction riêng giúp job đơn giản và tránh một booking lỗi làm rollback cả batch.

## Flash Sale Traffic

Assessment target là khoảng 50,000 users và peak khoảng 300-500 booking requests mỗi phút. Mức này vừa phải với API và PostgreSQL được index tốt, nhưng contention vẫn có thể cao nếu nhiều request tập trung vào một ticket category hoặc voucher hot.

Approach:

- Giữ booking transactions ngắn.
- Dùng một guarded inventory update cho selected ticket category.
- Serialize per-user voucher checks bằng transaction-scoped advisory lock và guard campaign-wide usage bằng `usedCount < maxUsage`.
- Validate lỗi rẻ trước khi mở transaction nếu có thể.
- Dùng database constraints cho final correctness.
- Dùng Redis cho rate limiting và short-lived idempotency/cache support khi cần.
- Thêm indexes cho listing, lookup, và expiration jobs.
- Tách read APIs khỏi write-heavy reservation APIs.

Với flash sale rất hot, row của ticket category có thể thành contention point vì PostgreSQL phải serialize updates vào row đó. Điều này chấp nhận được trong assessment vì correctness quan trọng hơn throughput tối đa. Có script simulation `npm run simulate:concurrent-bookings`, yêu cầu local PostgreSQL.

## Rate Limiting

API dùng `@nestjs/throttler` cho process-local rate limiting đơn giản. Có default limit toàn cục, và `POST /bookings` có limit chặt hơn vì booking creation đụng inventory và vouchers.

Đây là cách nhẹ cho assessment. Process-local throttling không đủ cho production chạy nhiều instances vì mỗi API instance có counter riêng. Production nên dùng Redis-backed throttler, API gateway rate limiting, hoặc load balancer policy để share traffic limits.

Rate limiting giúp giảm spikes không cần thiết, nhưng không đảm bảo correctness. PostgreSQL transactions, guarded inventory updates, idempotency constraints, và voucher guarded updates mới là nguồn correctness.

## Read Caching

API dùng short in-memory cache cho read-heavy concert endpoints:

- `GET /concerts`
- `GET /concerts/:id/ticket-categories`

Default TTL là 30 giây. Cache giảm database reads lặp lại trong traffic spike nhưng vẫn giới hạn staleness. Booking writes, payment, cancellation, voucher holds, và inventory updates không được cache.

PostgreSQL vẫn là source of truth. Cached concert và ticket category responses chỉ là read copies ngắn hạn. Inventory correctness vẫn được PostgreSQL enforce lúc booking, nên ticket-category read hơi stale không thể gây overselling.

## Trade-Offs

- Guarded PostgreSQL updates dễ reasoning và đúng, nhưng serialize writes trên cùng ticket category row.
- PostgreSQL là source of truth giúp tránh split-brain inventory state, nhưng critical write paths phải transactional.
- Redis không được dùng làm durable inventory storage, giảm complexity nhưng giới hạn peak throughput optimizations.
- Schema track reservation và sold counts trực tiếp trên ticket categories. Cách này dễ query, nhưng cần transactional updates cẩn thận.
- Không có payment gateway, nên payment-related booking states chỉ được model và simulate.

## Future Improvements

- Thêm authentication và role-based authorization.
- Thêm monitoring và retry handling mạnh hơn cho booking expiration job.
- Thêm integration tests cho concurrent reservation attempts.
- Thêm Redis-backed rate limiting và idempotency response caching.
- Thêm observability cho booking failures, expiration counts, và voucher rejection reasons.
- Thêm audit fields tốt hơn cho operation users khi có authentication.

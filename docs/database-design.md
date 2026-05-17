# Thiết Kế Database

## Hiện Trạng Implement

Prisma schema định nghĩa core data model cho booking platform. Codebase hiện đã implement basic concert APIs, voucher campaign admin APIs, và core customer booking flow.

## Các Bảng

### User

Lưu thông tin customer cần cho bookings và voucher usage.

Fields quan trọng:

- `email` là unique.
- `createdAt` và `updatedAt` dùng để theo dõi lifecycle cơ bản.

### Concert

Lưu thông tin concert như title, description, venue, start time, và publishing status.

`Concert.status` có thể là:

- `DRAFT`
- `PUBLISHED`
- `CANCELLED`

Concert listing dùng indexes trên `status + startTime` và `startTime`.

### TicketCategory

Lưu ticket inventory và price cho từng loại vé của concert, ví dụ Standard hoặc VIP.

Fields quan trọng:

- `concertId` liên kết category với concert.
- `price` lưu dạng decimal value.
- `totalQuantity` là tổng số vé được cấu hình.
- `reservedQuantity` là số vé đang được giữ bởi active bookings.
- `soldQuantity` là số vé đã bán thành công.

Index trên `concertId` hỗ trợ load categories theo concert. Index trên `concertId + name` hỗ trợ lookup category trong một concert.

### Voucher

Lưu rule của promotional voucher campaign.

Fields quan trọng:

- `code` là unique.
- `discountType` có thể là `PERCENTAGE` hoặc `FIXED`.
- `discountValue` lưu phần trăm hoặc số tiền giảm.
- `maxUsage` là giới hạn usage toàn campaign.
- `usedCount` mặc định là `0`.
- `maxUsagePerUser` giới hạn usage theo user.
- `startsAt` và `endsAt` định nghĩa active window.
- `status` có thể là `ACTIVE` hoặc `INACTIVE`.

Indexes hỗ trợ voucher code lookup và active campaign filtering theo `status + startsAt + endsAt`.

### Booking

Lưu ticket reservation và amount calculation của customer.

Fields quan trọng:

- `userId`, `concertId`, và `ticketCategoryId` xác định ai đặt vé gì.
- `voucherId` nullable vì booking có thể không dùng voucher.
- `quantity` lưu số lượng vé yêu cầu.
- `originalAmount`, `discountAmount`, và `finalAmount` lưu số tiền tính toán.
- `status` theo dõi booking lifecycle.
- `idempotencyKey` ngăn duplicate booking do retry.
- `expiresAt` hỗ trợ reservation expiration.

Unique constraint trên `userId + idempotencyKey` là lớp bảo vệ chính để tránh duplicate booking. Indexes hỗ trợ user booking lists, concert booking monitoring, voucher lookup, ticket category lookup, và expiration jobs.

### VoucherUsage

Lưu record voucher redemption.

Fields quan trọng:

- `voucherId` liên kết tới voucher campaign.
- `userId` ghi nhận ai dùng voucher.
- `bookingId` là unique, nghĩa là một booking chỉ có một voucher usage record.
- `createdAt` hỗ trợ auditing.

Index trên `voucherId + userId` hỗ trợ kiểm tra per-user voucher usage.

### BookingStatusHistory

Lưu lịch sử thay đổi trạng thái booking.

Fields quan trọng:

- `bookingId` liên kết tới booking.
- `fromStatus` nullable cho transition đầu tiên.
- `toStatus` lưu trạng thái mới.
- `changedBy` lưu ai hoặc thành phần nào thay đổi status, ví dụ user, admin, hoặc worker.
- `reason` nullable và lưu operational context.

Indexes hỗ trợ load timeline của booking và filter theo target status theo thời gian.

## Inventory Fields

Ticket inventory nằm trên `TicketCategory`:

- `totalQuantity`: tổng số vé cấu hình cho category.
- `reservedQuantity`: số vé đang được giữ bởi reservations chưa paid, cancelled, failed, hoặc expired.
- `soldQuantity`: số vé đã bán thành công.

Công thức available quantity:

```text
available = totalQuantity - reservedQuantity - soldQuantity
```

Booking reservation tăng `reservedQuantity`. Payment thành công chuyển quantity từ reserved sang sold. Cancellation và expiration giảm `reservedQuantity`. Expiration được xử lý bởi scheduled booking expiration job.

Reservation dùng guarded PostgreSQL update trong Prisma transaction:

```sql
UPDATE "TicketCategory"
SET "reservedQuantity" = "reservedQuantity" + requested_quantity
WHERE "id" = ticket_category_id
  AND ("totalQuantity" - "reservedQuantity" - "soldQuantity") >= requested_quantity
RETURNING *
```

Nếu statement không trả về row, booking request fail vì không đủ inventory. Vì check và increment nằm trong cùng một row update, concurrent requests không thể reserve nhiều hơn số vé available.

Payment và cancellation cũng dùng guarded updates để `reservedQuantity` không bị âm khi có racing state changes.

## Constraints Quan Trọng

- `User.email` là unique.
- `Voucher.code` là unique.
- `Booking.userId + Booking.idempotencyKey` là unique.
- `VoucherUsage.bookingId` là unique.
- Foreign keys restrict deletion cho core booking dependencies.
- `BookingStatusHistory` bị delete khi booking bị delete vì nó chỉ có ý nghĩa trong phạm vi booking đó.

Voucher usage concurrency được bảo vệ bởi hai quyết định ở service layer:

- Campaign-wide usage dùng atomic guarded update với `usedCount < maxUsage`.
- Per-user usage được check sau khi lấy PostgreSQL transaction-scoped advisory lock cho voucher/user pair.

## Indexes Quan Trọng

Concert listing:

- `Concert.status + Concert.startTime`
- `Concert.startTime`

Ticket category listing:

- `TicketCategory.concertId`
- `TicketCategory.concertId + TicketCategory.name`

Voucher lookup:

- `Voucher.code`
- `Voucher.status + Voucher.startsAt + Voucher.endsAt`
- `VoucherUsage.voucherId + VoucherUsage.userId`

Booking listing và monitoring:

- `Booking.userId + Booking.status + Booking.createdAt`
- `Booking.concertId + Booking.status + Booking.createdAt`
- `Booking.ticketCategoryId`
- `Booking.voucherId`

Expiration job:

- `Booking.status + Booking.expiresAt`

Status history:

- `BookingStatusHistory.bookingId + BookingStatusHistory.createdAt`
- `BookingStatusHistory.toStatus + BookingStatusHistory.createdAt`

## Booking Status State Machine

Current booking statuses:

- `RECEIVED`: booking request được nhận vào hệ thống.
- `WAITING_FOR_PAYMENT`: vé đã được reserve và booking đang chờ payment-like step.
- `PAID`: booking đã final và inventory được tính là sold.
- `CANCELLED`: booking bị hủy trước khi hoàn tất.
- `EXPIRED`: booking reservation hết hạn.
- `FAILED`: booking thất bại do validation, operation, hoặc suspicious behavior handling.

Expected transitions:

```text
RECEIVED -> WAITING_FOR_PAYMENT
WAITING_FOR_PAYMENT -> PAID
WAITING_FOR_PAYMENT -> CANCELLED
WAITING_FOR_PAYMENT -> EXPIRED
RECEIVED -> FAILED
WAITING_FOR_PAYMENT -> FAILED
```

Manual operation APIs có thể update status, nhưng luôn phải tạo `BookingStatusHistory` và giữ inventory consistent.

# Quy Ước Code

Tài liệu này giải thích cách tổ chức và mở rộng code trong dự án assessment này.

Mục tiêu chính là correctness, clarity, và dễ review.

## Quy Ước Cấu Trúc Project

Source code nằm trong `src/`.

Các module chính hiện tại:

- `health`: health check endpoint.
- `concerts`: customer concert APIs và admin concert APIs.
- `vouchers`: admin voucher APIs và voucher business logic.
- `bookings`: customer booking APIs, admin booking APIs, booking expiration job, và booking business logic.
- `prisma`: Prisma module và service dùng chung.

Mỗi feature nên nằm trong module riêng. Không đặt business logic không liên quan vào `app.module.ts`.

## Cách Thêm Module Mới

Với feature mới, tạo folder trong `src/feature-name`.

Các file nên có:

- `feature-name.module.ts`
- `feature-name.controller.ts`
- `feature-name.service.ts`
- `dto/*.dto.ts`
- `feature-name.service.spec.ts`

Nếu cần database, import `PrismaModule`.

Chỉ đăng ký module mới vào `AppModule` sau khi đã wire và test.

## Cách Thêm API Endpoint Mới

Thêm route trong controller.

Controller method nên:

- Nhận route params, query params, và body DTOs.
- Gọi service method.
- Trả về kết quả từ service.
- Không chứa business logic.

Thêm Swagger decorators:

- `@ApiTags(...)` trên controller.
- `@ApiOkResponse(...)` hoặc `@ApiCreatedResponse(...)` trên endpoint.
- `@ApiProperty(...)` examples trong DTO fields.

## Quy Ước DTO Validation

Dùng DTO classes cho request bodies và query params.

Dùng `class-validator`, ví dụ:

- `@IsString()`
- `@IsNotEmpty()`
- `@IsInt()`
- `@Min()`
- `@IsEnum()`
- `@IsDateString()`

Dùng `class-transformer` cho query params dạng number:

```ts
@Type(() => Number)
```

Không tin raw request input trong service. Controller nên truyền DTO đã được validate.

## Trách Nhiệm Của Service Và Controller

Controllers phải mỏng.

Controllers xử lý:

- Routing.
- DTO input.
- Swagger metadata.

Services chứa business logic.

Services xử lý:

- Database queries.
- Transactions.
- Business validation.
- State transitions.
- Inventory changes.
- Voucher checks.

## Quy Ước Error Handling

Dùng NestJS HTTP exceptions:

- `NotFoundException` khi resource không tồn tại.
- `BadRequestException` khi request vi phạm business rules.
- `ConflictException` khi conflict unique constraint hoặc duplicate business action.

Error message nên rõ ràng, nhưng không lộ chi tiết implementation bên trong.

## Quy Ước Transaction Cho Critical Writes

Transaction là nhóm thao tác database chạy cùng nhau: hoặc tất cả thành công, hoặc tất cả rollback.

Dùng Prisma transactions cho các write ảnh hưởng nhiều business objects.

Transaction bắt buộc cho:

- Booking creation.
- Inventory reservation.
- Voucher hold hoặc release.
- Booking payment.
- Booking cancellation.
- Booking expiration.
- Manual booking status update có ảnh hưởng inventory hoặc voucher usage.

Không tách các thay đổi này thành nhiều database calls độc lập.

## Quy Ước An Toàn Inventory

Không bao giờ thay đổi ticket inventory ngoài transaction.

Dùng guarded database update cho thay đổi nhạy cảm về inventory. Ví dụ:

```sql
UPDATE "TicketCategory"
SET "reservedQuantity" = "reservedQuantity" + requested_quantity
WHERE "id" = ticket_category_id
  AND ("totalQuantity" - "reservedQuantity" - "soldQuantity") >= requested_quantity
RETURNING *
```

Nếu update không trả về row nào, xem đó là business failure.

Không tính available quantity trong application code rồi update inventory sau. Pattern đó có thể gây overselling khi có concurrent requests.

## Quy Ước Testing

Dùng service tests tập trung cho business logic.

Các case quan trọng cần test:

- Successful path.
- Invalid input hoặc invalid state.
- Insufficient inventory.
- Idempotency retry.
- Voucher limit failures.
- State transition failures.
- Inventory release hoặc movement.

Tránh flaky tests phụ thuộc real time hoặc external services, trừ khi đó là integration tests rõ ràng.

## Quy Ước Naming

Dùng tên domain rõ ràng:

- `Concert`
- `TicketCategory`
- `Voucher`
- `Booking`
- `VoucherUsage`
- `BookingStatusHistory`

DTO names kết thúc bằng `Dto`, ví dụ:

- `CreateBookingDto`
- `BookingResponseDto`
- `AdminBookingsQueryDto`

Service method names nên mô tả business intent:

- `createBooking`
- `payBooking`
- `cancelBooking`
- `validateAndHoldVoucher`
- `releaseVoucherUsage`

## Quy Ước Swagger Documentation

Mỗi controller nên có `@ApiTags`.

Mỗi request DTO và response DTO nên có `@ApiProperty` hoặc `@ApiPropertyOptional` examples.

Swagger tags nên thống nhất:

- Health
- Concerts
- Bookings
- Admin Concerts
- Admin Bookings
- Vouchers

Swagger có tại:

- `/docs`
- `/api/docs`

## Thêm Booking Business Rule An Toàn

Khi thêm rule liên quan booking:

1. Thêm rule trong service layer.
2. Quyết định rule có cần chạy trong booking transaction không.
3. Nếu rule ảnh hưởng inventory, voucher usage, hoặc booking status, giữ rule trong transaction.
4. Cập nhật state transition validation nếu rule thay đổi booking states.
5. Thêm hoặc cập nhật `BookingStatusHistory` khi status thay đổi.
6. Thêm service tests cho success và failure cases.
7. Cập nhật README hoặc docs nếu behavior thay đổi.

## Tránh Thay Đổi Inventory Ngoài Transaction

Inventory fields gồm:

- `totalQuantity`
- `reservedQuantity`
- `soldQuantity`

Chỉ update `reservedQuantity` hoặc `soldQuantity` trong transaction.

Inventory có thể thay đổi trong các flow:

- Booking reservation.
- Payment.
- Cancellation.
- Expiration.
- Manual admin status update.

Nếu feature mới cần thay đổi inventory, dùng lại pattern an toàn: transaction cộng guarded update.

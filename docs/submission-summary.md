# Tóm Tắt Nộp Bài

## Giới Thiệu Dự Án

Repository này là backend technical assessment cho Concert Ticket Booking Platform.

Mục tiêu là thể hiện backend design, correctness, code structure, database modeling, và documentation. Đây không phải là hệ thống production-ready.

## Những Gì Đã Implement

- NestJS backend với TypeScript.
- PostgreSQL database schema với Prisma ORM.
- Docker Compose cho PostgreSQL và Redis.
- Customer APIs cho concerts, ticket categories, bookings, simulated payment, và cancellation.
- Admin APIs cho concerts, ticket categories, vouchers, booking listing, và manual booking status updates.
- Booking idempotency bằng `userId + idempotencyKey`.
- Inventory-safe booking reservation.
- Voucher validation và usage holding.
- Booking expiration job.
- Booking status history.
- Swagger/OpenAPI documentation.
- Postman collection.
- Focused Jest service tests.

## Quyết Định Kỹ Thuật Chính

- PostgreSQL là source of truth cho booking, inventory, voucher, và status history data.
- Inventory reservation dùng guarded PostgreSQL update trong transaction để chống overselling.
- Booking retries được xử lý bằng idempotency key và database unique constraint.
- Voucher campaign usage được bảo vệ bằng transactional checks và guarded updates.
- Booking expiration chạy bằng scheduled job và release inventory an toàn.
- Redis được thêm như dependency, nhưng implementation hiện tại không dựa vào Redis để đảm bảo correctness.
- Rate limiting và read caching được giữ đơn giản và process-local.

## Cách Chạy Local

```bash
npm install
cp .env.example .env
docker compose up -d
npm run prisma:migrate
npm run prisma:generate
npm run prisma:seed
npm run start:dev
```

Chạy tests:

```bash
npm test
```

Build:

```bash
npm run build
```

## Swagger

Swagger có sau khi start server:

- `http://localhost:3000/docs`
- `http://localhost:3000/api/docs`

## Postman Collection

Postman collection:

```text
postman/concert-ticket-booking.postman_collection.json
```

Collection dùng `baseUrl = http://localhost:3000`.

IDs được database generate, nên dùng list/create APIs hoặc local database để điền Postman variables.

## Design Documents

- System design: `docs/system-design.md`
- Database design: `docs/database-design.md`
- Assumptions and limitations: `docs/assumptions-limitations.md`
- Coding guideline: `docs/coding-guideline.md`
- Vietnamese explanation: `docs/README.md`

## Assumptions Và Limitations Chính

- Backend only. Không có frontend.
- Không có real payment gateway. Payment được simulate.
- Không có authentication hoặc authorization.
- Admin APIs đại diện cho backend của Operation Dashboard, nhưng chưa được secure.
- Rate limiting và caching là process-local.
- Redis không dùng làm durable business state.
- Chưa production-ready.

## Known Issues

- Không có lint script.
- Local migration, seed, và concurrency simulation cần PostgreSQL đang chạy.
- `npm audit` có thể report dependency vulnerabilities từ dependency tree.

## Suggested Review Path

1. `README.md`
2. `docs/system-design.md`
3. `docs/database-design.md`
4. Swagger tại `/docs` hoặc `/api/docs`
5. `postman/concert-ticket-booking.postman_collection.json`
6. Key booking implementation: `src/bookings/bookings.service.ts`

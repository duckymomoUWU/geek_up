# Giả Định Và Giới Hạn

## Hiện Trạng Implement

Repository hiện đã implement:

- NestJS backend scaffold với TypeScript.
- Swagger/OpenAPI setup.
- Global DTO validation setup.
- Prisma schema cho users, concerts, ticket categories, vouchers, bookings, voucher usage, và booking status history.
- Initial migration SQL.
- Seed data cho local development.
- Docker Compose cho PostgreSQL và Redis.
- Endpoint `GET /health`.
- Basic concert và ticket category APIs.
- Voucher campaign admin APIs và internal voucher hold/release service methods được dùng trong booking flow.
- Core customer booking flow: reservation, detail lookup, simulated payment, và cancellation.
- Internal booking operation APIs: list bookings, xem booking detail, và manual status update.
- Scheduled booking expiration job.
- Jest setup với service tests cho business rules quan trọng.

## Chỉ Có Backend

Assessment này chỉ có backend. Không có frontend.

Operation Dashboard trong system design được đại diện bằng internal admin APIs, gồm concert management, voucher campaign management, và booking operation endpoints. Repository này không có dashboard UI.

## Không Có Payment Gateway Thật

Hệ thống chưa tích hợp payment provider thật.

Booking statuses có các trạng thái giống payment như `WAITING_FOR_PAYMENT` và `PAID`, nhưng không có external payment workflow, callback handling, reconciliation, hoặc refund logic.

Payment hiện chỉ là domain concept giả lập để phục vụ backend assessment.

## Không Có Authentication Hoặc Authorization Thật

Authentication và authorization chưa được implement.

Schema có `User`, nhưng chưa có login, session, JWT, API key, role model, hoặc admin permission system. Internal operation APIs chưa nên được xem là secure cho đến khi có authentication và role-based authorization.

## Business APIs Chưa Implement

Các phần sau cố ý chưa implement:

- Public standalone voucher validation APIs.
- Booking status tracking APIs riêng cho customer ngoài `GET /bookings/:id`.
- Redis-based rate limiting, caching, hoặc idempotency support.

Codebase hiện tại đã implement core booking system cho assessment, nhưng chưa phải là một production platform hoàn chỉnh.

## Chưa Production-Ready

Hệ thống này chưa production-ready.

Các phần production còn thiếu:

- Authentication và authorization.
- Real payment integration.
- Background worker coordination dạng distributed.
- Observability và alerting.
- Distributed request rate limiting.
- Security hardening.
- Deployment configuration.
- Load testing.
- Backup và recovery planning.
- Operational runbooks.

## Design Assumptions

- PostgreSQL là source of truth cho durable business state.
- Redis là optional supporting infrastructure cho rate limiting, caching, hoặc idempotency acceleration trong tương lai.
- Inventory correctness được đảm bảo trong booking services bằng PostgreSQL transactions và guarded atomic updates.
- Duplicate booking prevention dựa vào unique constraint `userId + idempotencyKey`.
- Voucher redemption được xử lý transactionally cùng booking reservation.
- Booking expiration được xử lý bằng scheduled job dựa trên `Booking.expiresAt`.

## Intentional Scope Limits

Assessment ưu tiên correctness, clarity, và explainability hơn là nhiều feature.

Repository cố ý tránh:

- Frontend implementation.
- Real payment integration.
- Complex distributed inventory systems.
- Redis làm durable inventory source.
- Premature microservice decomposition.
- Ghi documentation như thể feature đã hoàn thành khi thực tế chưa implement.

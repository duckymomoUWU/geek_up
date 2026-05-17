import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Booking,
  BookingStatus,
  ConcertStatus,
  Prisma,
  TicketCategory,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { validateBookingStatusTransition } from './booking-status-transition';
import { AdminBookingsQueryDto } from './dto/admin-bookings-query.dto';
import { AdminUpdateBookingStatusDto } from './dto/admin-update-booking-status.dto';
import { BookingResponseDto } from './dto/booking-response.dto';
import { CreateBookingDto } from './dto/create-booking.dto';

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchersService: VouchersService,
  ) {}

  async createBooking(dto: CreateBookingDto): Promise<BookingResponseDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existingBooking = await tx.booking.findUnique({
          where: {
            userId_idempotencyKey: {
              userId: dto.userId,
              idempotencyKey: dto.idempotencyKey,
            },
          },
        });

        if (existingBooking) {
          return this.toBookingResponse(existingBooking);
        }

        const concert = await tx.concert.findUnique({
          where: { id: dto.concertId },
        });

        if (!concert || concert.status !== ConcertStatus.PUBLISHED) {
          throw new NotFoundException('Published concert not found');
        }

        const ticketCategory = await tx.ticketCategory.findFirst({
          where: {
            id: dto.ticketCategoryId,
            concertId: dto.concertId,
          },
        });

        if (!ticketCategory) {
          throw new NotFoundException('Ticket category not found for concert');
        }

        await this.reserveInventory(tx, dto.ticketCategoryId, dto.quantity);

        const now = new Date();
        const bookingId = randomUUID();
        const originalAmount = ticketCategory.price.mul(dto.quantity);
        const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);

        let booking = await tx.booking.create({
          data: {
            id: bookingId,
            userId: dto.userId,
            concertId: dto.concertId,
            ticketCategoryId: dto.ticketCategoryId,
            quantity: dto.quantity,
            originalAmount,
            discountAmount: new Prisma.Decimal(0),
            finalAmount: originalAmount,
            status: BookingStatus.WAITING_FOR_PAYMENT,
            idempotencyKey: dto.idempotencyKey,
            expiresAt,
          },
        });

        if (dto.voucherCode) {
          const heldVoucher = await this.vouchersService.validateAndHoldVoucher({
            voucherCode: dto.voucherCode,
            userId: dto.userId,
            bookingId,
            originalAmount,
            now,
            tx,
          });

          booking = await tx.booking.update({
            where: { id: bookingId },
            data: {
              voucherId: heldVoucher.voucherId,
              discountAmount: heldVoucher.discountAmount,
              finalAmount: heldVoucher.finalAmount,
            },
          });
        }

        await tx.bookingStatusHistory.create({
          data: {
            bookingId,
            fromStatus: null,
            toStatus: BookingStatus.WAITING_FOR_PAYMENT,
            changedBy: dto.userId,
            reason: 'Booking created',
          },
        });

        return this.toBookingResponse(booking);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existingBooking = await this.prisma.booking.findUnique({
          where: {
            userId_idempotencyKey: {
              userId: dto.userId,
              idempotencyKey: dto.idempotencyKey,
            },
          },
        });

        if (existingBooking) {
          return this.toBookingResponse(existingBooking);
        }
      }

      throw error;
    }
  }

  async findById(id: string): Promise<BookingResponseDto> {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return this.toBookingResponse(booking);
  }

  async findAllForAdmin(query: AdminBookingsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: Prisma.BookingWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.concertId ? { concertId: query.concertId } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
    };

    const [bookings, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      data: bookings.map((booking) => this.toBookingResponse(booking)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async payBooking(id: string): Promise<BookingResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id },
      });

      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      if (booking.status !== BookingStatus.WAITING_FOR_PAYMENT) {
        throw new BadRequestException('Only waiting bookings can be paid');
      }

      validateBookingStatusTransition(booking.status, BookingStatus.PAID);

      if (booking.expiresAt <= new Date()) {
        throw new BadRequestException('Expired bookings cannot be paid');
      }

      await this.markInventorySold(
        tx,
        booking.ticketCategoryId,
        booking.quantity,
      );

      const updatedBooking = await tx.booking.update({
        where: { id },
        data: { status: BookingStatus.PAID },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: id,
          fromStatus: BookingStatus.WAITING_FOR_PAYMENT,
          toStatus: BookingStatus.PAID,
          changedBy: booking.userId,
          reason: 'Payment simulated successfully',
        },
      });

      return this.toBookingResponse(updatedBooking);
    });
  }

  async cancelBooking(id: string): Promise<BookingResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id },
      });

      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      if (booking.status !== BookingStatus.WAITING_FOR_PAYMENT) {
        throw new BadRequestException('Only waiting bookings can be cancelled');
      }

      validateBookingStatusTransition(booking.status, BookingStatus.CANCELLED);

      await this.releaseInventory(
        tx,
        booking.ticketCategoryId,
        booking.quantity,
      );
      await this.vouchersService.releaseVoucherUsage(id, tx);

      const updatedBooking = await tx.booking.update({
        where: { id },
        data: { status: BookingStatus.CANCELLED },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: id,
          fromStatus: BookingStatus.WAITING_FOR_PAYMENT,
          toStatus: BookingStatus.CANCELLED,
          changedBy: booking.userId,
          reason: 'Booking cancelled by customer',
        },
      });

      return this.toBookingResponse(updatedBooking);
    });
  }

  async updateStatusManually(
    id: string,
    dto: AdminUpdateBookingStatusDto,
  ): Promise<BookingResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id },
      });

      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      validateBookingStatusTransition(booking.status, dto.status);

      if (booking.status === BookingStatus.WAITING_FOR_PAYMENT) {
        if (dto.status === BookingStatus.PAID) {
          await this.markInventorySold(
            tx,
            booking.ticketCategoryId,
            booking.quantity,
          );
        }

        if (
          dto.status === BookingStatus.CANCELLED ||
          dto.status === BookingStatus.EXPIRED ||
          dto.status === BookingStatus.FAILED
        ) {
          await this.releaseInventory(
            tx,
            booking.ticketCategoryId,
            booking.quantity,
          );
          await this.vouchersService.releaseVoucherUsage(id, tx);
        }
      }

      const updatedBooking = await tx.booking.update({
        where: { id },
        data: { status: dto.status },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: id,
          fromStatus: booking.status,
          toStatus: dto.status,
          changedBy: 'OPERATOR',
          reason: dto.reason,
        },
      });

      return this.toBookingResponse(updatedBooking);
    });
  }

  private async reserveInventory(
    tx: Prisma.TransactionClient,
    ticketCategoryId: string,
    quantity: number,
  ): Promise<TicketCategory> {
    // This single guarded UPDATE is the overselling protection. PostgreSQL
    // rechecks the WHERE clause while taking the row update lock, so concurrent
    // requests for the same ticket category cannot all reserve the same units.
    const updatedRows = await tx.$queryRaw<TicketCategory[]>`
      UPDATE "TicketCategory"
      SET "reservedQuantity" = "reservedQuantity" + ${quantity},
          "updatedAt" = NOW()
      WHERE "id" = ${ticketCategoryId}
        AND ("totalQuantity" - "reservedQuantity" - "soldQuantity") >= ${quantity}
      RETURNING *
    `;

    if (updatedRows.length !== 1) {
      throw new BadRequestException('Not enough tickets available');
    }

    return updatedRows[0];
  }

  private async markInventorySold(
    tx: Prisma.TransactionClient,
    ticketCategoryId: string,
    quantity: number,
  ): Promise<void> {
    // Payment and cancellation also use guarded updates so reserved inventory
    // cannot go negative if two state changes race for the same booking data.
    const updatedRows = await tx.$queryRaw<TicketCategory[]>`
      UPDATE "TicketCategory"
      SET "reservedQuantity" = "reservedQuantity" - ${quantity},
          "soldQuantity" = "soldQuantity" + ${quantity},
          "updatedAt" = NOW()
      WHERE "id" = ${ticketCategoryId}
        AND "reservedQuantity" >= ${quantity}
      RETURNING *
    `;

    if (updatedRows.length !== 1) {
      throw new BadRequestException('Reserved inventory is not available');
    }
  }

  private async releaseInventory(
    tx: Prisma.TransactionClient,
    ticketCategoryId: string,
    quantity: number,
  ): Promise<void> {
    const updatedRows = await tx.$queryRaw<TicketCategory[]>`
      UPDATE "TicketCategory"
      SET "reservedQuantity" = "reservedQuantity" - ${quantity},
          "updatedAt" = NOW()
      WHERE "id" = ${ticketCategoryId}
        AND "reservedQuantity" >= ${quantity}
      RETURNING *
    `;

    if (updatedRows.length !== 1) {
      throw new BadRequestException('Reserved inventory is not available');
    }
  }

  private toBookingResponse(booking: Booking): BookingResponseDto {
    return {
      id: booking.id,
      userId: booking.userId,
      concertId: booking.concertId,
      ticketCategoryId: booking.ticketCategoryId,
      voucherId: booking.voucherId,
      quantity: booking.quantity,
      originalAmount: booking.originalAmount.toString(),
      discountAmount: booking.discountAmount.toString(),
      finalAmount: booking.finalAmount.toString(),
      status: booking.status,
      idempotencyKey: booking.idempotencyKey,
      expiresAt: booking.expiresAt,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    };
  }
}

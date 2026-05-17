import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Booking, BookingStatus, Prisma, TicketCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { VouchersService } from '../vouchers/vouchers.service';

const EXPIRATION_BATCH_SIZE = 50;

@Injectable()
export class BookingExpirationService {
  private readonly logger = new Logger(BookingExpirationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchersService: VouchersService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireDueBookingsCron(): Promise<void> {
    const result = await this.expireDueBookings();

    if (result.expiredCount > 0) {
      this.logger.log(`Expired ${result.expiredCount} booking(s)`);
    }
  }

  async expireDueBookings(
    now = new Date(),
    limit = EXPIRATION_BATCH_SIZE,
  ): Promise<{ expiredCount: number }> {
    const expiredCandidates = await this.prisma.booking.findMany({
      where: {
        status: BookingStatus.WAITING_FOR_PAYMENT,
        expiresAt: { lte: now },
      },
      orderBy: { expiresAt: 'asc' },
      take: limit,
    });

    let expiredCount = 0;

    for (const booking of expiredCandidates) {
      const expired = await this.expireBookingIfStillWaiting(booking.id, now);

      if (expired) {
        expiredCount += 1;
      }
    }

    return { expiredCount };
  }

  private async expireBookingIfStillWaiting(
    bookingId: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updatedRows = await tx.$queryRaw<Booking[]>`
        UPDATE "Booking"
        SET "status" = ${BookingStatus.EXPIRED}::"BookingStatus",
            "updatedAt" = NOW()
        WHERE "id" = ${bookingId}
          AND "status" = ${BookingStatus.WAITING_FOR_PAYMENT}::"BookingStatus"
          AND "expiresAt" <= ${now}
        RETURNING *
      `;

      if (updatedRows.length !== 1) {
        return false;
      }

      const expiredBooking = updatedRows[0];
      await this.releaseInventory(
        tx,
        expiredBooking.ticketCategoryId,
        expiredBooking.quantity,
      );
      await this.vouchersService.releaseVoucherUsage(expiredBooking.id, tx);

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: expiredBooking.id,
          fromStatus: BookingStatus.WAITING_FOR_PAYMENT,
          toStatus: BookingStatus.EXPIRED,
          changedBy: 'SYSTEM',
          reason: 'Booking expired after payment window elapsed',
        },
      });

      return true;
    });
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
      throw new Error('Reserved inventory is not available for expiration');
    }
  }
}

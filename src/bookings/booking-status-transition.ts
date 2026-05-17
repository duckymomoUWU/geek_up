import { BadRequestException } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';

const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.RECEIVED]: [
    BookingStatus.WAITING_FOR_PAYMENT,
    BookingStatus.CANCELLED,
    BookingStatus.FAILED,
  ],
  [BookingStatus.WAITING_FOR_PAYMENT]: [
    BookingStatus.PAID,
    BookingStatus.CANCELLED,
    BookingStatus.EXPIRED,
    BookingStatus.FAILED,
  ],
  [BookingStatus.PAID]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.EXPIRED]: [],
  [BookingStatus.FAILED]: [],
};

export function validateBookingStatusTransition(
  fromStatus: BookingStatus,
  toStatus: BookingStatus,
): void {
  if (fromStatus === toStatus) {
    throw new BadRequestException(`Booking is already ${toStatus}`);
  }

  if (!ALLOWED_TRANSITIONS[fromStatus].includes(toStatus)) {
    throw new BadRequestException(
      `Cannot change booking status from ${fromStatus} to ${toStatus}`,
    );
  }
}

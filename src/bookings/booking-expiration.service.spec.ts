import { BookingStatus, Prisma } from '@prisma/client';
import { BookingExpirationService } from './booking-expiration.service';

const now = new Date('2026-05-17T00:00:00.000Z');

const expiredBooking = {
  id: 'booking-1',
  userId: 'user-1',
  concertId: 'concert-1',
  ticketCategoryId: 'category-1',
  voucherId: 'voucher-1',
  quantity: 2,
  originalAmount: new Prisma.Decimal('3000000'),
  discountAmount: new Prisma.Decimal('300000'),
  finalAmount: new Prisma.Decimal('2700000'),
  status: BookingStatus.EXPIRED,
  idempotencyKey: 'idem-1',
  expiresAt: new Date('2026-05-16T23:59:00.000Z'),
  createdAt: now,
  updatedAt: now,
};

describe('BookingExpirationService', () => {
  const tx = {
    $queryRaw: jest.fn(),
    bookingStatusHistory: {
      create: jest.fn(),
    },
  };

  const prisma = {
    booking: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const vouchersService = {
    releaseVoucherUsage: jest.fn(),
  };

  let service: BookingExpirationService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((callback) => callback(tx));
    service = new BookingExpirationService(
      prisma as never,
      vouchersService as never,
    );
  });

  it('expires waiting bookings and releases inventory and voucher usage', async () => {
    prisma.booking.findMany.mockResolvedValue([{ id: 'booking-1' }]);
    tx.$queryRaw
      .mockResolvedValueOnce([expiredBooking])
      .mockResolvedValueOnce([{ id: 'category-1', reservedQuantity: 0 }]);
    tx.bookingStatusHistory.create.mockResolvedValue({});

    const result = await service.expireDueBookings(now, 10);

    expect(prisma.booking.findMany).toHaveBeenCalledWith({
      where: {
        status: BookingStatus.WAITING_FOR_PAYMENT,
        expiresAt: { lte: now },
      },
      orderBy: { expiresAt: 'asc' },
      take: 10,
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.$queryRaw.mock.calls[1][0].join('')).toContain(
      '"reservedQuantity" = "reservedQuantity" -',
    );
    expect(vouchersService.releaseVoucherUsage).toHaveBeenCalledWith(
      'booking-1',
      tx,
    );
    expect(tx.bookingStatusHistory.create).toHaveBeenCalledWith({
      data: {
        bookingId: 'booking-1',
        fromStatus: BookingStatus.WAITING_FOR_PAYMENT,
        toStatus: BookingStatus.EXPIRED,
        changedBy: 'SYSTEM',
        reason: 'Booking expired after payment window elapsed',
      },
    });
    expect(result).toEqual({ expiredCount: 1 });
  });

  it('does not release inventory when candidate is no longer waiting', async () => {
    prisma.booking.findMany.mockResolvedValue([{ id: 'booking-1' }]);
    tx.$queryRaw.mockResolvedValueOnce([]);

    const result = await service.expireDueBookings(now, 10);

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(vouchersService.releaseVoucherUsage).not.toHaveBeenCalled();
    expect(tx.bookingStatusHistory.create).not.toHaveBeenCalled();
    expect(result).toEqual({ expiredCount: 0 });
  });

  it('processes only a small batch', async () => {
    prisma.booking.findMany.mockResolvedValue([]);

    await service.expireDueBookings(now, 5);

    expect(prisma.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 5 }),
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

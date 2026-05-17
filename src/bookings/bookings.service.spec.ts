import { BadRequestException } from '@nestjs/common';
import { BookingStatus, ConcertStatus, Prisma } from '@prisma/client';
import { BookingsService } from './bookings.service';

const now = new Date('2026-05-17T00:00:00.000Z');
const future = new Date('2099-01-01T00:00:00.000Z');

const ticketCategory = {
  id: 'category-1',
  concertId: 'concert-1',
  name: 'VIP',
  price: new Prisma.Decimal('1500000'),
  totalQuantity: 100,
  reservedQuantity: 0,
  soldQuantity: 0,
  createdAt: now,
  updatedAt: now,
};

const waitingBooking = {
  id: 'booking-1',
  userId: 'user-1',
  concertId: 'concert-1',
  ticketCategoryId: 'category-1',
  voucherId: null,
  quantity: 2,
  originalAmount: new Prisma.Decimal('3000000'),
  discountAmount: new Prisma.Decimal('0'),
  finalAmount: new Prisma.Decimal('3000000'),
  status: BookingStatus.WAITING_FOR_PAYMENT,
  idempotencyKey: 'idem-1',
  expiresAt: future,
  createdAt: now,
  updatedAt: now,
};

describe('BookingsService', () => {
  const tx = {
    booking: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    concert: {
      findUnique: jest.fn(),
    },
    ticketCategory: {
      findFirst: jest.fn(),
    },
    bookingStatusHistory: {
      create: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  const prisma = {
    $transaction: jest.fn(),
    booking: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  const vouchersService = {
    validateAndHoldVoucher: jest.fn(),
    releaseVoucherUsage: jest.fn(),
  };

  let service: BookingsService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((callback) => callback(tx));
    service = new BookingsService(prisma as never, vouchersService as never);
  });

  function mockSuccessfulCreateDependencies() {
    tx.booking.findUnique.mockResolvedValue(null);
    tx.concert.findUnique.mockResolvedValue({
      id: 'concert-1',
      status: ConcertStatus.PUBLISHED,
    });
    tx.ticketCategory.findFirst.mockResolvedValue(ticketCategory);
    tx.$queryRaw.mockResolvedValue([ticketCategory]);
    tx.booking.create.mockResolvedValue(waitingBooking);
    tx.bookingStatusHistory.create.mockResolvedValue({});
  }

  it('creates a waiting booking and reserves inventory', async () => {
    mockSuccessfulCreateDependencies();

    const result = await service.createBooking({
      userId: 'user-1',
      concertId: 'concert-1',
      ticketCategoryId: 'category-1',
      quantity: 2,
      idempotencyKey: 'idem-1',
    });

    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.booking.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        concertId: 'concert-1',
        ticketCategoryId: 'category-1',
        quantity: 2,
        originalAmount: new Prisma.Decimal('3000000'),
        discountAmount: new Prisma.Decimal(0),
        finalAmount: new Prisma.Decimal('3000000'),
        status: BookingStatus.WAITING_FOR_PAYMENT,
        idempotencyKey: 'idem-1',
      }),
    });
    expect(tx.bookingStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        bookingId: expect.any(String),
        fromStatus: null,
        toStatus: BookingStatus.WAITING_FOR_PAYMENT,
      }),
    });
    expect(result.status).toBe(BookingStatus.WAITING_FOR_PAYMENT);
    expect(result.originalAmount).toBe('3000000');
  });

  it('rejects booking when there are not enough tickets', async () => {
    mockSuccessfulCreateDependencies();
    tx.$queryRaw.mockResolvedValue([]);

    await expect(
      service.createBooking({
        userId: 'user-1',
        concertId: 'concert-1',
        ticketCategoryId: 'category-1',
        quantity: 200,
        idempotencyKey: 'idem-1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  it('returns an existing booking for an idempotency retry', async () => {
    tx.booking.findUnique.mockResolvedValue(waitingBooking);

    const result = await service.createBooking({
      userId: 'user-1',
      concertId: 'concert-1',
      ticketCategoryId: 'category-1',
      quantity: 2,
      idempotencyKey: 'idem-1',
    });

    expect(result.id).toBe('booking-1');
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.booking.create).not.toHaveBeenCalled();
    expect(tx.bookingStatusHistory.create).not.toHaveBeenCalled();
  });

  it('holds a voucher and updates booking amounts', async () => {
    mockSuccessfulCreateDependencies();
    vouchersService.validateAndHoldVoucher.mockResolvedValue({
      voucherId: 'voucher-1',
      discountAmount: new Prisma.Decimal('300000'),
      finalAmount: new Prisma.Decimal('2700000'),
    });
    tx.booking.update.mockResolvedValue({
      ...waitingBooking,
      voucherId: 'voucher-1',
      discountAmount: new Prisma.Decimal('300000'),
      finalAmount: new Prisma.Decimal('2700000'),
    });

    const result = await service.createBooking({
      userId: 'user-1',
      concertId: 'concert-1',
      ticketCategoryId: 'category-1',
      quantity: 2,
      voucherCode: 'FLASH10',
      idempotencyKey: 'idem-1',
    });

    expect(vouchersService.validateAndHoldVoucher).toHaveBeenCalledWith(
      expect.objectContaining({
        voucherCode: 'FLASH10',
        userId: 'user-1',
        originalAmount: new Prisma.Decimal('3000000'),
        tx,
      }),
    );
    expect(tx.booking.update).toHaveBeenCalledWith({
      where: { id: expect.any(String) },
      data: {
        voucherId: 'voucher-1',
        discountAmount: new Prisma.Decimal('300000'),
        finalAmount: new Prisma.Decimal('2700000'),
      },
    });
    expect(result.finalAmount).toBe('2700000');
  });

  it('rolls back when voucher max usage is exceeded', async () => {
    mockSuccessfulCreateDependencies();
    vouchersService.validateAndHoldVoucher.mockRejectedValue(
      new BadRequestException('Voucher usage limit reached'),
    );

    await expect(
      service.createBooking({
        userId: 'user-1',
        concertId: 'concert-1',
        ticketCategoryId: 'category-1',
        quantity: 2,
        voucherCode: 'FLASH10',
        idempotencyKey: 'idem-1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('pays a waiting booking and moves reserved inventory to sold', async () => {
    tx.booking.findUnique.mockResolvedValue(waitingBooking);
    tx.$queryRaw.mockResolvedValue([ticketCategory]);
    tx.booking.update.mockResolvedValue({
      ...waitingBooking,
      status: BookingStatus.PAID,
    });
    tx.bookingStatusHistory.create.mockResolvedValue({});

    const result = await service.payBooking('booking-1');

    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain(
      '"reservedQuantity" = "reservedQuantity" -',
    );
    expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain(
      '"soldQuantity" = "soldQuantity" +',
    );
    expect(tx.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: BookingStatus.PAID },
    });
    expect(tx.bookingStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        fromStatus: BookingStatus.WAITING_FOR_PAYMENT,
        toStatus: BookingStatus.PAID,
      }),
    });
    expect(result.status).toBe(BookingStatus.PAID);
  });

  it.each([BookingStatus.CANCELLED, BookingStatus.EXPIRED])(
    'rejects payment for %s booking',
    async (status) => {
      tx.booking.findUnique.mockResolvedValue({
        ...waitingBooking,
        status,
      });

      await expect(service.payBooking('booking-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(tx.$queryRaw).not.toHaveBeenCalled();
      expect(tx.booking.update).not.toHaveBeenCalled();
    },
  );

  it('cancels a waiting booking and releases inventory', async () => {
    tx.booking.findUnique.mockResolvedValue(waitingBooking);
    tx.$queryRaw.mockResolvedValue([ticketCategory]);
    tx.booking.update.mockResolvedValue({
      ...waitingBooking,
      status: BookingStatus.CANCELLED,
    });
    tx.bookingStatusHistory.create.mockResolvedValue({});

    const result = await service.cancelBooking('booking-1');

    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain(
      '"reservedQuantity" = "reservedQuantity" -',
    );
    expect(tx.$queryRaw.mock.calls[0][0].join('')).not.toContain(
      '"soldQuantity" = "soldQuantity" +',
    );
    expect(vouchersService.releaseVoucherUsage).toHaveBeenCalledWith(
      'booking-1',
      tx,
    );
    expect(tx.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: BookingStatus.CANCELLED },
    });
    expect(result.status).toBe(BookingStatus.CANCELLED);
  });

  it('lists bookings for admin with filters and pagination', async () => {
    prisma.booking.findMany.mockReturnValue('findManyPromise');
    prisma.booking.count.mockReturnValue('countPromise');
    prisma.$transaction.mockResolvedValue([[waitingBooking], 1]);

    const result = await service.findAllForAdmin({
      status: BookingStatus.WAITING_FOR_PAYMENT,
      concertId: 'concert-1',
      userId: 'user-1',
      page: 2,
      limit: 10,
    });

    expect(prisma.booking.findMany).toHaveBeenCalledWith({
      where: {
        status: BookingStatus.WAITING_FOR_PAYMENT,
        concertId: 'concert-1',
        userId: 'user-1',
      },
      orderBy: { createdAt: 'desc' },
      skip: 10,
      take: 10,
    });
    expect(result.meta).toEqual({
      page: 2,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });

  it('manually marks a waiting booking as paid and records operator history', async () => {
    tx.booking.findUnique.mockResolvedValue(waitingBooking);
    tx.$queryRaw.mockResolvedValue([ticketCategory]);
    tx.booking.update.mockResolvedValue({
      ...waitingBooking,
      status: BookingStatus.PAID,
    });
    tx.bookingStatusHistory.create.mockResolvedValue({});

    const result = await service.updateStatusManually('booking-1', {
      status: BookingStatus.PAID,
      reason: 'Payment verified by operation team',
    });

    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: BookingStatus.PAID },
    });
    expect(tx.bookingStatusHistory.create).toHaveBeenCalledWith({
      data: {
        bookingId: 'booking-1',
        fromStatus: BookingStatus.WAITING_FOR_PAYMENT,
        toStatus: BookingStatus.PAID,
        changedBy: 'OPERATOR',
        reason: 'Payment verified by operation team',
      },
    });
    expect(result.status).toBe(BookingStatus.PAID);
  });

  it('manually expires a waiting booking and releases inventory and voucher usage', async () => {
    tx.booking.findUnique.mockResolvedValue(waitingBooking);
    tx.$queryRaw.mockResolvedValue([ticketCategory]);
    tx.booking.update.mockResolvedValue({
      ...waitingBooking,
      status: BookingStatus.EXPIRED,
    });
    tx.bookingStatusHistory.create.mockResolvedValue({});

    const result = await service.updateStatusManually('booking-1', {
      status: BookingStatus.EXPIRED,
      reason: 'Reservation timeout handled manually',
    });

    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(vouchersService.releaseVoucherUsage).toHaveBeenCalledWith(
      'booking-1',
      tx,
    );
    expect(tx.bookingStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        changedBy: 'OPERATOR',
        toStatus: BookingStatus.EXPIRED,
        reason: 'Reservation timeout handled manually',
      }),
    });
    expect(result.status).toBe(BookingStatus.EXPIRED);
  });

  it('rejects unsafe manual transition from paid back to waiting', async () => {
    tx.booking.findUnique.mockResolvedValue({
      ...waitingBooking,
      status: BookingStatus.PAID,
    });

    await expect(
      service.updateStatusManually('booking-1', {
        status: BookingStatus.WAITING_FOR_PAYMENT,
        reason: 'Unsafe rollback',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.booking.update).not.toHaveBeenCalled();
  });

  it('rejects invalid status transitions', async () => {
    tx.booking.findUnique.mockResolvedValue({
      ...waitingBooking,
      status: BookingStatus.PAID,
    });

    await expect(service.cancelBooking('booking-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tx.booking.update).not.toHaveBeenCalled();
  });
});

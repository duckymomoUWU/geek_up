import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DiscountType, Prisma, VoucherStatus } from '@prisma/client';
import { VouchersService } from './vouchers.service';

const now = new Date('2026-08-01T00:00:00.000Z');

const activeVoucher = {
  id: 'voucher-1',
  code: 'FLASH10',
  discountType: DiscountType.PERCENTAGE,
  discountValue: new Prisma.Decimal('10'),
  maxUsage: 100,
  usedCount: 0,
  maxUsagePerUser: 1,
  startsAt: new Date('2026-07-01T00:00:00.000Z'),
  endsAt: new Date('2026-12-31T23:59:59.000Z'),
  status: VoucherStatus.ACTIVE,
  createdAt: now,
  updatedAt: now,
};

describe('VouchersService', () => {
  const prisma = {
    $transaction: jest.fn(),
    voucher: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    voucherUsage: {
      count: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    $executeRaw: jest.fn(),
  };

  let service: VouchersService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((callback) => callback(prisma));
    service = new VouchersService(prisma as never);
  });

  it('creates a voucher when business rules are valid', async () => {
    prisma.voucher.create.mockResolvedValue(activeVoucher);

    const result = await service.createVoucher({
      code: 'FLASH10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: '10',
      maxUsage: 100,
      maxUsagePerUser: 1,
      startsAt: '2026-07-01T00:00:00.000Z',
      endsAt: '2026-12-31T23:59:59.000Z',
      status: VoucherStatus.ACTIVE,
    });

    expect(prisma.voucher.create).toHaveBeenCalledWith({
      data: {
        code: 'FLASH10',
        discountType: DiscountType.PERCENTAGE,
        discountValue: '10',
        maxUsage: 100,
        maxUsagePerUser: 1,
        startsAt: new Date('2026-07-01T00:00:00.000Z'),
        endsAt: new Date('2026-12-31T23:59:59.000Z'),
        status: VoucherStatus.ACTIVE,
      },
    });
    expect(result.discountValue).toBe('10');
  });

  it('rejects percentage discounts outside 1 to 100', async () => {
    await expect(
      service.createVoucher({
        code: 'BAD',
        discountType: DiscountType.PERCENTAGE,
        discountValue: '101',
        maxUsage: 100,
        maxUsagePerUser: 1,
        startsAt: '2026-07-01T00:00:00.000Z',
        endsAt: '2026-12-31T23:59:59.000Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects invalid voucher windows', async () => {
    await expect(
      service.createVoucher({
        code: 'BAD',
        discountType: DiscountType.FIXED,
        discountValue: '100000',
        maxUsage: 100,
        maxUsagePerUser: 1,
        startsAt: '2026-12-31T23:59:59.000Z',
        endsAt: '2026-07-01T00:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('maps duplicate voucher codes to conflict errors', async () => {
    prisma.voucher.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.createVoucher({
        code: 'FLASH10',
        discountType: DiscountType.PERCENTAGE,
        discountValue: '10',
        maxUsage: 100,
        maxUsagePerUser: 1,
        startsAt: '2026-07-01T00:00:00.000Z',
        endsAt: '2026-12-31T23:59:59.000Z',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('holds a voucher and calculates a percentage discount', async () => {
    prisma.voucher.findUnique.mockResolvedValue(activeVoucher);
    prisma.voucherUsage.count.mockResolvedValue(0);
    prisma.voucher.updateMany.mockResolvedValue({ count: 1 });
    prisma.voucherUsage.create.mockResolvedValue({
      id: 'usage-1',
      voucherId: activeVoucher.id,
      userId: 'user-1',
      bookingId: 'booking-1',
      createdAt: now,
    });

    const result = await service.validateAndHoldVoucher({
      voucherCode: 'FLASH10',
      userId: 'user-1',
      bookingId: 'booking-1',
      originalAmount: '1000000',
      now,
    });

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.voucher.updateMany).toHaveBeenCalledWith({
      where: {
        id: activeVoucher.id,
        usedCount: { lt: activeVoucher.maxUsage },
      },
      data: {
        usedCount: { increment: 1 },
      },
    });
    expect(prisma.voucherUsage.create).toHaveBeenCalledWith({
      data: {
        voucherId: activeVoucher.id,
        userId: 'user-1',
        bookingId: 'booking-1',
      },
    });
    expect(result.discountAmount.toString()).toBe('100000');
    expect(result.finalAmount.toString()).toBe('900000');
  });

  it('rejects missing vouchers', async () => {
    prisma.voucher.findUnique.mockResolvedValue(null);

    await expect(
      service.validateAndHoldVoucher({
        voucherCode: 'MISSING',
        userId: 'user-1',
        bookingId: 'booking-1',
        originalAmount: '1000000',
        now,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects inactive vouchers', async () => {
    prisma.voucher.findUnique.mockResolvedValue({
      ...activeVoucher,
      status: VoucherStatus.INACTIVE,
    });

    await expect(
      service.validateAndHoldVoucher({
        voucherCode: 'FLASH10',
        userId: 'user-1',
        bookingId: 'booking-1',
        originalAmount: '1000000',
        now,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects expired vouchers', async () => {
    prisma.voucher.findUnique.mockResolvedValue({
      ...activeVoucher,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2026-01-31T23:59:59.000Z'),
    });

    await expect(
      service.validateAndHoldVoucher({
        voucherCode: 'FLASH10',
        userId: 'user-1',
        bookingId: 'booking-1',
        originalAmount: '1000000',
        now,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.voucher.updateMany).not.toHaveBeenCalled();
  });

  it('rejects vouchers that already reached maxUsage before hold', async () => {
    prisma.voucher.findUnique.mockResolvedValue({
      ...activeVoucher,
      maxUsage: 100,
      usedCount: 100,
    });

    await expect(
      service.validateAndHoldVoucher({
        voucherCode: 'FLASH10',
        userId: 'user-1',
        bookingId: 'booking-1',
        originalAmount: '1000000',
        now,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.voucherUsage.count).not.toHaveBeenCalled();
    expect(prisma.voucher.updateMany).not.toHaveBeenCalled();
  });

  it('rejects per-user usage limit exhaustion', async () => {
    prisma.voucher.findUnique.mockResolvedValue(activeVoucher);
    prisma.voucherUsage.count.mockResolvedValue(1);

    await expect(
      service.validateAndHoldVoucher({
        voucherCode: 'FLASH10',
        userId: 'user-1',
        bookingId: 'booking-2',
        originalAmount: '1000000',
        now,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.voucher.updateMany).not.toHaveBeenCalled();
  });

  it('rejects campaign usage limit exhaustion from guarded update', async () => {
    prisma.voucher.findUnique.mockResolvedValue(activeVoucher);
    prisma.voucherUsage.count.mockResolvedValue(0);
    prisma.voucher.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.validateAndHoldVoucher({
        voucherCode: 'FLASH10',
        userId: 'user-1',
        bookingId: 'booking-1',
        originalAmount: '1000000',
        now,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('releases voucher usage for a booking', async () => {
    prisma.voucherUsage.findUnique.mockResolvedValue({
      id: 'usage-1',
      voucherId: activeVoucher.id,
      userId: 'user-1',
      bookingId: 'booking-1',
      createdAt: now,
    });

    await service.releaseVoucherUsage('booking-1');

    expect(prisma.voucherUsage.delete).toHaveBeenCalledWith({
      where: { bookingId: 'booking-1' },
    });
    expect(prisma.voucher.update).toHaveBeenCalledWith({
      where: { id: activeVoucher.id },
      data: {
        usedCount: { decrement: 1 },
      },
    });
  });
});

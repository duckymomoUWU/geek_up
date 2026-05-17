import {
  BookingStatus,
  ConcertStatus,
  DiscountType,
  PrismaClient,
  VoucherStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const alice = await prisma.user.upsert({
    where: { email: 'alice@example.com' },
    update: {},
    create: {
      name: 'Alice Nguyen',
      email: 'alice@example.com',
    },
  });

  const bob = await prisma.user.upsert({
    where: { email: 'bob@example.com' },
    update: {},
    create: {
      name: 'Bob Tran',
      email: 'bob@example.com',
    },
  });

  const charlie = await prisma.user.upsert({
    where: { email: 'charlie@example.com' },
    update: {},
    create: {
      name: 'Charlie Le',
      email: 'charlie@example.com',
    },
  });

  const dana = await prisma.user.upsert({
    where: { email: 'dana@example.com' },
    update: {},
    create: {
      name: 'Dana Pham',
      email: 'dana@example.com',
    },
  });

  const indieNight =
    (await prisma.concert.findFirst({
      where: {
        title: 'Indie Night Live',
        startTime: new Date('2026-08-15T12:00:00.000Z'),
      },
    })) ??
    (await prisma.concert.create({
      data: {
        title: 'Indie Night Live',
        description: 'An evening concert featuring local indie bands.',
        venue: 'Saigon Music Hall',
        startTime: new Date('2026-08-15T12:00:00.000Z'),
        status: ConcertStatus.PUBLISHED,
      },
    }));

  const summerBeats =
    (await prisma.concert.findFirst({
      where: {
        title: 'Summer Beats Festival',
        startTime: new Date('2026-09-20T11:00:00.000Z'),
      },
    })) ??
    (await prisma.concert.create({
      data: {
        title: 'Summer Beats Festival',
        description: 'Outdoor festival with pop and electronic artists.',
        venue: 'City Stadium',
        startTime: new Date('2026-09-20T11:00:00.000Z'),
        status: ConcertStatus.DRAFT,
      },
    }));

  const ticketCategories = [
    {
      concertId: indieNight.id,
      name: 'Standard',
      price: '750000',
      totalQuantity: 1000,
    },
    {
      concertId: indieNight.id,
      name: 'VIP',
      price: '1500000',
      totalQuantity: 150,
    },
    {
      concertId: summerBeats.id,
      name: 'Early Bird',
      price: '500000',
      totalQuantity: 500,
    },
  ];

  for (const category of ticketCategories) {
    const existing = await prisma.ticketCategory.findFirst({
      where: {
        concertId: category.concertId,
        name: category.name,
      },
    });

    if (existing) {
      await prisma.ticketCategory.update({
        where: { id: existing.id },
        data: {
          price: category.price,
          totalQuantity: category.totalQuantity,
        },
      });
      continue;
    }

    await prisma.ticketCategory.create({
      data: category,
    });
  }

  await prisma.voucher.upsert({
    where: { code: 'FLASH10' },
    update: {},
    create: {
      code: 'FLASH10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: '10',
      maxUsage: 200,
      maxUsagePerUser: 1,
      startsAt: new Date('2026-07-01T00:00:00.000Z'),
      endsAt: new Date('2026-12-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
  });

  await prisma.voucher.upsert({
    where: { code: 'CANCELSEED' },
    update: {
      discountType: DiscountType.FIXED,
      discountValue: '25000',
      maxUsage: 20,
      maxUsagePerUser: 5,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2099-12-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
    create: {
      code: 'CANCELSEED',
      discountType: DiscountType.FIXED,
      discountValue: '25000',
      maxUsage: 20,
      maxUsagePerUser: 5,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2099-12-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
  });

  await prisma.voucher.upsert({
    where: { code: 'SAVE100K' },
    update: {},
    create: {
      code: 'SAVE100K',
      discountType: DiscountType.FIXED,
      discountValue: '100000',
      maxUsage: 100,
      maxUsagePerUser: 1,
      startsAt: new Date('2026-07-01T00:00:00.000Z'),
      endsAt: new Date('2026-10-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
  });

  await prisma.voucher.upsert({
    where: { code: 'EXPIRED10' },
    update: {
      discountType: DiscountType.PERCENTAGE,
      discountValue: '10',
      maxUsage: 100,
      maxUsagePerUser: 1,
      startsAt: new Date('2025-01-01T00:00:00.000Z'),
      endsAt: new Date('2025-12-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
    create: {
      code: 'EXPIRED10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: '10',
      maxUsage: 100,
      maxUsagePerUser: 1,
      startsAt: new Date('2025-01-01T00:00:00.000Z'),
      endsAt: new Date('2025-12-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
  });

  await prisma.voucher.upsert({
    where: { code: 'INACTIVE10' },
    update: {
      discountType: DiscountType.PERCENTAGE,
      discountValue: '10',
      maxUsage: 100,
      maxUsagePerUser: 1,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2099-12-31T23:59:59.000Z'),
      status: VoucherStatus.INACTIVE,
    },
    create: {
      code: 'INACTIVE10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: '10',
      maxUsage: 100,
      maxUsagePerUser: 1,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2099-12-31T23:59:59.000Z'),
      status: VoucherStatus.INACTIVE,
    },
  });

  await prisma.voucher.upsert({
    where: { code: 'LIMITED1' },
    update: {
      discountType: DiscountType.FIXED,
      discountValue: '50000',
      maxUsage: 1,
      maxUsagePerUser: 1,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2099-12-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
    create: {
      code: 'LIMITED1',
      discountType: DiscountType.FIXED,
      discountValue: '50000',
      maxUsage: 1,
      maxUsagePerUser: 1,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2099-12-31T23:59:59.000Z'),
      status: VoucherStatus.ACTIVE,
    },
  });

  const limitedConcert =
    (await prisma.concert.findFirst({
      where: {
        title: 'Limited Seats Test Concert',
        startTime: new Date('2099-02-01T12:00:00.000Z'),
      },
    })) ??
    (await prisma.concert.create({
      data: {
        title: 'Limited Seats Test Concert',
        description: 'Small inventory concert for testing insufficient tickets.',
        venue: 'Test Venue',
        startTime: new Date('2099-02-01T12:00:00.000Z'),
        status: ConcertStatus.PUBLISHED,
      },
    }));

  const limitedCategory = await prisma.ticketCategory.findFirst({
    where: {
      concertId: limitedConcert.id,
      name: 'Only One Seat',
    },
  });

  if (limitedCategory) {
    await prisma.ticketCategory.update({
      where: { id: limitedCategory.id },
      data: {
        price: '100000',
        totalQuantity: 1,
      },
    });
  } else {
    await prisma.ticketCategory.create({
      data: {
        concertId: limitedConcert.id,
        name: 'Only One Seat',
        price: '100000',
        totalQuantity: 1,
      },
    });
  }

  const scenarioConcert =
    (await prisma.concert.findFirst({
      where: {
        title: 'Scenario Test Concert',
        startTime: new Date('2099-03-01T12:00:00.000Z'),
      },
    })) ??
    (await prisma.concert.create({
      data: {
        title: 'Scenario Test Concert',
        description: 'Concert with prepared categories and bookings for API testing.',
        venue: 'Scenario Test Venue',
        startTime: new Date('2099-03-01T12:00:00.000Z'),
        status: ConcertStatus.PUBLISHED,
      },
    }));

  async function upsertScenarioCategory(
    name: string,
    price: string,
    totalQuantity: number,
    reservedQuantity = 0,
    soldQuantity = 0,
  ) {
    const existing = await prisma.ticketCategory.findFirst({
      where: {
        concertId: scenarioConcert.id,
        name,
      },
    });

    if (existing) {
      return prisma.ticketCategory.update({
        where: { id: existing.id },
        data: {
          price,
          totalQuantity,
          reservedQuantity,
          soldQuantity,
        },
      });
    }

    return prisma.ticketCategory.create({
      data: {
        concertId: scenarioConcert.id,
        name,
        price,
        totalQuantity,
        reservedQuantity,
        soldQuantity,
      },
    });
  }

  const happyPathCategory = await upsertScenarioCategory(
    'Happy Path Seats',
    '200000',
    20,
  );
  const paySeedCategory = await upsertScenarioCategory(
    'Pay Seed Seat',
    '300000',
    5,
    1,
  );
  const cancelSeedCategory = await upsertScenarioCategory(
    'Cancel Seed Seat',
    '300000',
    5,
    1,
  );
  const expireSeedCategory = await upsertScenarioCategory(
    'Expire Seed Seat',
    '300000',
    5,
    1,
  );
  const paidSeedCategory = await upsertScenarioCategory(
    'Already Paid Seat',
    '300000',
    5,
    0,
    1,
  );
  const cancelledSeedCategory = await upsertScenarioCategory(
    'Already Cancelled Seat',
    '300000',
    5,
  );
  const soldOutCategory = await upsertScenarioCategory(
    'Sold Out Seat',
    '300000',
    1,
    0,
    1,
  );

  async function ensureStatusHistory(
    bookingId: string,
    toStatus: BookingStatus,
    reason: string,
    fromStatus: BookingStatus | null = null,
  ) {
    const existing = await prisma.bookingStatusHistory.findFirst({
      where: {
        bookingId,
        toStatus,
        reason,
      },
    });

    if (!existing) {
      await prisma.bookingStatusHistory.create({
        data: {
          bookingId,
          fromStatus,
          toStatus,
          changedBy: 'SEED',
          reason,
        },
      });
    }
  }

  async function upsertScenarioBooking(params: {
    userId: string;
    ticketCategoryId: string;
    quantity: number;
    originalAmount: string;
    discountAmount?: string;
    finalAmount: string;
    status: BookingStatus;
    idempotencyKey: string;
    expiresAt: Date;
    voucherCode?: string;
    historyReason: string;
  }) {
    const voucher = params.voucherCode
      ? await prisma.voucher.findUnique({ where: { code: params.voucherCode } })
      : null;

    const booking = await prisma.booking.upsert({
      where: {
        userId_idempotencyKey: {
          userId: params.userId,
          idempotencyKey: params.idempotencyKey,
        },
      },
      update: {
        concertId: scenarioConcert.id,
        ticketCategoryId: params.ticketCategoryId,
        voucherId: voucher?.id,
        quantity: params.quantity,
        originalAmount: params.originalAmount,
        discountAmount: params.discountAmount ?? '0',
        finalAmount: params.finalAmount,
        status: params.status,
        expiresAt: params.expiresAt,
      },
      create: {
        userId: params.userId,
        concertId: scenarioConcert.id,
        ticketCategoryId: params.ticketCategoryId,
        voucherId: voucher?.id,
        quantity: params.quantity,
        originalAmount: params.originalAmount,
        discountAmount: params.discountAmount ?? '0',
        finalAmount: params.finalAmount,
        status: params.status,
        idempotencyKey: params.idempotencyKey,
        expiresAt: params.expiresAt,
      },
    });

    if (voucher) {
      await prisma.voucherUsage.upsert({
        where: { bookingId: booking.id },
        update: {
          voucherId: voucher.id,
          userId: params.userId,
        },
        create: {
          voucherId: voucher.id,
          userId: params.userId,
          bookingId: booking.id,
        },
      });
    }

    await ensureStatusHistory(
      booking.id,
      params.status,
      params.historyReason,
      null,
    );

    return booking;
  }

  const paySeedBooking = await upsertScenarioBooking({
    userId: alice.id,
    ticketCategoryId: paySeedCategory.id,
    quantity: 1,
    originalAmount: '300000',
    finalAmount: '300000',
    status: BookingStatus.WAITING_FOR_PAYMENT,
    idempotencyKey: 'seed-pay-waiting',
    expiresAt: new Date('2099-03-01T12:15:00.000Z'),
    historyReason: 'Seed waiting booking for payment test',
  });

  const cancelSeedBooking = await upsertScenarioBooking({
    userId: bob.id,
    ticketCategoryId: cancelSeedCategory.id,
    quantity: 1,
    originalAmount: '300000',
    discountAmount: '25000',
    finalAmount: '275000',
    status: BookingStatus.WAITING_FOR_PAYMENT,
    idempotencyKey: 'seed-cancel-waiting',
    expiresAt: new Date('2099-03-01T12:15:00.000Z'),
    voucherCode: 'CANCELSEED',
    historyReason: 'Seed waiting booking for cancellation test',
  });

  const expireSeedBooking = await upsertScenarioBooking({
    userId: charlie.id,
    ticketCategoryId: expireSeedCategory.id,
    quantity: 1,
    originalAmount: '300000',
    finalAmount: '300000',
    status: BookingStatus.WAITING_FOR_PAYMENT,
    idempotencyKey: 'seed-expire-waiting',
    expiresAt: new Date('2026-01-01T00:00:00.000Z'),
    historyReason: 'Seed expired waiting booking for expiration job test',
  });

  const paidSeedBooking = await upsertScenarioBooking({
    userId: dana.id,
    ticketCategoryId: paidSeedCategory.id,
    quantity: 1,
    originalAmount: '300000',
    finalAmount: '300000',
    status: BookingStatus.PAID,
    idempotencyKey: 'seed-already-paid',
    expiresAt: new Date('2099-03-01T12:15:00.000Z'),
    historyReason: 'Seed paid booking for invalid transition test',
  });

  const cancelledSeedBooking = await upsertScenarioBooking({
    userId: charlie.id,
    ticketCategoryId: cancelledSeedCategory.id,
    quantity: 1,
    originalAmount: '300000',
    finalAmount: '300000',
    status: BookingStatus.CANCELLED,
    idempotencyKey: 'seed-already-cancelled',
    expiresAt: new Date('2099-03-01T12:15:00.000Z'),
    historyReason: 'Seed cancelled booking for invalid payment test',
  });

  const cancelSeedVoucher = await prisma.voucher.findUnique({
    where: { code: 'CANCELSEED' },
    select: { id: true },
  });

  if (cancelSeedVoucher) {
    const usageCount = await prisma.voucherUsage.count({
      where: { voucherId: cancelSeedVoucher.id },
    });

    await prisma.voucher.update({
      where: { id: cancelSeedVoucher.id },
      data: { usedCount: usageCount },
    });
  }

  console.log('Seed data created:', {
    users: [alice.email, bob.email],
    extraUsers: [charlie.email, dana.email],
    concerts: [
      indieNight.title,
      summerBeats.title,
      limitedConcert.title,
      scenarioConcert.title,
    ],
    scenarioCategories: {
      happyPathCategory: happyPathCategory.id,
      soldOutCategory: soldOutCategory.id,
    },
    scenarioBookings: {
      paySeedBooking: paySeedBooking.id,
      cancelSeedBooking: cancelSeedBooking.id,
      expireSeedBooking: expireSeedBooking.id,
      paidSeedBooking: paidSeedBooking.id,
      cancelledSeedBooking: cancelledSeedBooking.id,
    },
    vouchers: [
      'FLASH10',
      'SAVE100K',
      'EXPIRED10',
      'INACTIVE10',
      'LIMITED1',
      'CANCELSEED',
    ],
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

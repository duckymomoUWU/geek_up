import { randomUUID } from 'node:crypto';
import { ConcertStatus } from '@prisma/client';
import { BookingsService } from '../src/bookings/bookings.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { VouchersService } from '../src/vouchers/vouchers.service';

async function main() {
  const prisma = new PrismaService();
  const vouchersService = new VouchersService(prisma);
  const bookingsService = new BookingsService(prisma, vouchersService);

  await prisma.$connect();

  const runId = randomUUID();
  const totalTickets = 5;
  const concurrentAttempts = 20;

  try {
    const concert = await prisma.concert.create({
      data: {
        title: `Concurrency Simulation ${runId}`,
        description: 'Temporary concert for concurrent booking simulation.',
        venue: 'Simulation Venue',
        startTime: new Date('2099-01-01T00:00:00.000Z'),
        status: ConcertStatus.PUBLISHED,
      },
    });

    const ticketCategory = await prisma.ticketCategory.create({
      data: {
        concertId: concert.id,
        name: 'Limited',
        price: '100000',
        totalQuantity: totalTickets,
      },
    });

    const users = await Promise.all(
      Array.from({ length: concurrentAttempts }, (_, index) =>
        prisma.user.create({
          data: {
            name: `Simulation User ${index + 1}`,
            email: `simulation-${runId}-${index + 1}@example.com`,
          },
        }),
      ),
    );

    const attempts = await Promise.allSettled(
      users.map((user, index) =>
        bookingsService.createBooking({
          userId: user.id,
          concertId: concert.id,
          ticketCategoryId: ticketCategory.id,
          quantity: 1,
          idempotencyKey: `simulation-${runId}-${index + 1}`,
        }),
      ),
    );

    const successful = attempts.filter(
      (attempt) => attempt.status === 'fulfilled',
    );
    const failed = attempts.filter((attempt) => attempt.status === 'rejected');
    const finalCategory = await prisma.ticketCategory.findUniqueOrThrow({
      where: { id: ticketCategory.id },
    });

    console.log({
      concurrentAttempts,
      totalTickets,
      successfulBookings: successful.length,
      failedBookings: failed.length,
      reservedQuantity: finalCategory.reservedQuantity,
      soldQuantity: finalCategory.soldQuantity,
      availableQuantity:
        finalCategory.totalQuantity -
        finalCategory.reservedQuantity -
        finalCategory.soldQuantity,
    });

    if (successful.length !== totalTickets) {
      throw new Error(
        `Expected ${totalTickets} successful bookings, got ${successful.length}`,
      );
    }

    if (finalCategory.reservedQuantity !== totalTickets) {
      throw new Error(
        `Expected reservedQuantity ${totalTickets}, got ${finalCategory.reservedQuantity}`,
      );
    }

    if (
      finalCategory.reservedQuantity + finalCategory.soldQuantity >
      finalCategory.totalQuantity
    ) {
      throw new Error('Inventory was oversold');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

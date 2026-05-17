import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConcertStatus, Prisma } from '@prisma/client';
import { ConcertsService } from './concerts.service';

const now = new Date('2026-05-17T00:00:00.000Z');

const publishedConcert = {
  id: 'concert-1',
  title: 'Indie Night Live',
  description: 'An evening concert featuring local indie bands.',
  venue: 'Saigon Music Hall',
  startTime: new Date('2026-08-15T12:00:00.000Z'),
  status: ConcertStatus.PUBLISHED,
  createdAt: now,
  updatedAt: now,
};

describe('ConcertsService', () => {
  const prisma = {
    $transaction: jest.fn(),
    concert: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    ticketCategory: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
  };
  const cacheManager = {
    get: jest.fn(),
    set: jest.fn(),
  };

  let service: ConcertsService;

  beforeEach(() => {
    jest.clearAllMocks();
    cacheManager.get.mockResolvedValue(undefined);
    cacheManager.set.mockResolvedValue(undefined);
    service = new ConcertsService(prisma as never, cacheManager as never);
  });

  it('lists only published concerts with pagination metadata', async () => {
    prisma.concert.findMany.mockReturnValue('findManyPromise');
    prisma.concert.count.mockReturnValue('countPromise');
    prisma.$transaction.mockResolvedValue([[publishedConcert], 1]);

    const result = await service.findPublished({ page: 2, limit: 10 });

    expect(prisma.concert.findMany).toHaveBeenCalledWith({
      where: { status: ConcertStatus.PUBLISHED },
      orderBy: { startTime: 'asc' },
      skip: 10,
      take: 10,
    });
    expect(prisma.concert.count).toHaveBeenCalledWith({
      where: { status: ConcertStatus.PUBLISHED },
    });
    expect(result).toEqual({
      data: [publishedConcert],
      meta: {
        page: 2,
        limit: 10,
        total: 1,
        totalPages: 1,
      },
    });
    expect(cacheManager.set).toHaveBeenCalledWith(
      'concerts:published:page:2:limit:10',
      result,
    );
  });

  it('returns cached published concerts without querying prisma', async () => {
    const cached = {
      data: [publishedConcert],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    };
    cacheManager.get.mockResolvedValue(cached);

    const result = await service.findPublished({});

    expect(result).toBe(cached);
    expect(prisma.concert.findMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('throws when a published concert detail is not found', async () => {
    prisma.concert.findFirst.mockResolvedValue(null);

    await expect(service.findPublishedById('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns ticket categories with calculated available quantity', async () => {
    prisma.concert.findFirst.mockResolvedValue({ id: 'concert-1' });
    prisma.ticketCategory.findMany.mockResolvedValue([
      {
        id: 'category-1',
        concertId: 'concert-1',
        name: 'VIP',
        price: new Prisma.Decimal('1500000'),
        totalQuantity: 150,
        reservedQuantity: 10,
        soldQuantity: 25,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const result =
      await service.findTicketCategoriesForPublishedConcert('concert-1');

    expect(result[0]).toMatchObject({
      id: 'category-1',
      price: '1500000',
      totalQuantity: 150,
      reservedQuantity: 10,
      soldQuantity: 25,
      availableQuantity: 115,
    });
    expect(cacheManager.set).toHaveBeenCalledWith(
      'concerts:concert-1:ticket-categories',
      result,
    );
  });

  it('returns cached ticket categories without querying prisma', async () => {
    const cached = [
      {
        id: 'category-1',
        concertId: 'concert-1',
        name: 'VIP',
        price: '1500000',
        totalQuantity: 150,
        reservedQuantity: 10,
        soldQuantity: 25,
        availableQuantity: 115,
        createdAt: now,
        updatedAt: now,
      },
    ];
    cacheManager.get.mockResolvedValue(cached);

    const result =
      await service.findTicketCategoriesForPublishedConcert('concert-1');

    expect(result).toBe(cached);
    expect(prisma.concert.findFirst).not.toHaveBeenCalled();
    expect(prisma.ticketCategory.findMany).not.toHaveBeenCalled();
  });

  it('creates concerts as draft by default', async () => {
    prisma.concert.create.mockResolvedValue({
      ...publishedConcert,
      status: ConcertStatus.DRAFT,
    });

    await service.createConcert({
      title: 'Indie Night Live',
      description: 'An evening concert featuring local indie bands.',
      venue: 'Saigon Music Hall',
      startTime: '2026-08-15T12:00:00.000Z',
    });

    expect(prisma.concert.create).toHaveBeenCalledWith({
      data: {
        title: 'Indie Night Live',
        description: 'An evening concert featuring local indie bands.',
        venue: 'Saigon Music Hall',
        startTime: new Date('2026-08-15T12:00:00.000Z'),
        status: ConcertStatus.DRAFT,
      },
    });
  });

  it('does not publish cancelled concerts', async () => {
    prisma.concert.findUnique.mockResolvedValue({
      ...publishedConcert,
      status: ConcertStatus.CANCELLED,
    });

    await expect(service.publishConcert('concert-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.concert.update).not.toHaveBeenCalled();
  });

  it('does not create ticket categories for cancelled concerts', async () => {
    prisma.concert.findUnique.mockResolvedValue({
      ...publishedConcert,
      status: ConcertStatus.CANCELLED,
    });

    await expect(
      service.createTicketCategory('concert-1', {
        name: 'VIP',
        price: '1500000',
        totalQuantity: 150,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.ticketCategory.create).not.toHaveBeenCalled();
  });
});

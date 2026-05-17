import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Concert, ConcertStatus, TicketCategory } from '@prisma/client';
import { Cache } from 'cache-manager';
import { PrismaService } from '../prisma/prisma.service';
import { ConcertResponseDto } from './dto/concert-response.dto';
import { CreateConcertDto } from './dto/create-concert.dto';
import { CreateTicketCategoryDto } from './dto/create-ticket-category.dto';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import { TicketCategoryResponseDto } from './dto/ticket-category-response.dto';

@Injectable()
export class ConcertsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async findPublished(query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const cacheKey = `concerts:published:page:${page}:limit:${limit}`;
    const cached = await this.cacheManager.get<{
      data: ConcertResponseDto[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }>(cacheKey);

    if (cached) {
      return cached;
    }

    const [concerts, total] = await this.prisma.$transaction([
      this.prisma.concert.findMany({
        where: { status: ConcertStatus.PUBLISHED },
        orderBy: { startTime: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.concert.count({
        where: { status: ConcertStatus.PUBLISHED },
      }),
    ]);

    const result = {
      data: concerts.map((concert) => this.toConcertResponse(concert)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };

    await this.cacheManager.set(cacheKey, result);
    return result;
  }

  async findPublishedById(id: string): Promise<ConcertResponseDto> {
    const concert = await this.prisma.concert.findFirst({
      where: {
        id,
        status: ConcertStatus.PUBLISHED,
      },
    });

    if (!concert) {
      throw new NotFoundException('Published concert not found');
    }

    return this.toConcertResponse(concert);
  }

  async findTicketCategoriesForPublishedConcert(
    concertId: string,
  ): Promise<TicketCategoryResponseDto[]> {
    const cacheKey = `concerts:${concertId}:ticket-categories`;
    const cached =
      await this.cacheManager.get<TicketCategoryResponseDto[]>(cacheKey);

    if (cached) {
      return cached;
    }

    await this.ensurePublishedConcert(concertId);

    const ticketCategories = await this.prisma.ticketCategory.findMany({
      where: { concertId },
      orderBy: { createdAt: 'asc' },
    });

    const result = ticketCategories.map((ticketCategory) =>
      this.toTicketCategoryResponse(ticketCategory),
    );

    await this.cacheManager.set(cacheKey, result);
    return result;
  }

  async createConcert(dto: CreateConcertDto): Promise<ConcertResponseDto> {
    const concert = await this.prisma.concert.create({
      data: {
        title: dto.title,
        description: dto.description,
        venue: dto.venue,
        startTime: new Date(dto.startTime),
        status: ConcertStatus.DRAFT,
      },
    });

    return this.toConcertResponse(concert);
  }

  async publishConcert(id: string): Promise<ConcertResponseDto> {
    const concert = await this.prisma.concert.findUnique({
      where: { id },
    });

    if (!concert) {
      throw new NotFoundException('Concert not found');
    }

    if (concert.status === ConcertStatus.CANCELLED) {
      throw new BadRequestException('Cancelled concerts cannot be published');
    }

    if (concert.status === ConcertStatus.PUBLISHED) {
      return this.toConcertResponse(concert);
    }

    const updatedConcert = await this.prisma.concert.update({
      where: { id },
      data: { status: ConcertStatus.PUBLISHED },
    });

    return this.toConcertResponse(updatedConcert);
  }

  async createTicketCategory(
    concertId: string,
    dto: CreateTicketCategoryDto,
  ): Promise<TicketCategoryResponseDto> {
    const concert = await this.prisma.concert.findUnique({
      where: { id: concertId },
    });

    if (!concert) {
      throw new NotFoundException('Concert not found');
    }

    if (concert.status === ConcertStatus.CANCELLED) {
      throw new BadRequestException(
        'Ticket categories cannot be added to cancelled concerts',
      );
    }

    const ticketCategory = await this.prisma.ticketCategory.create({
      data: {
        concertId,
        name: dto.name,
        price: dto.price,
        totalQuantity: dto.totalQuantity,
      },
    });

    return this.toTicketCategoryResponse(ticketCategory);
  }

  private async ensurePublishedConcert(id: string): Promise<void> {
    const concert = await this.prisma.concert.findFirst({
      where: {
        id,
        status: ConcertStatus.PUBLISHED,
      },
      select: { id: true },
    });

    if (!concert) {
      throw new NotFoundException('Published concert not found');
    }
  }

  private toConcertResponse(concert: Concert): ConcertResponseDto {
    return {
      id: concert.id,
      title: concert.title,
      description: concert.description,
      venue: concert.venue,
      startTime: concert.startTime,
      status: concert.status,
      createdAt: concert.createdAt,
      updatedAt: concert.updatedAt,
    };
  }

  private toTicketCategoryResponse(
    ticketCategory: TicketCategory,
  ): TicketCategoryResponseDto {
    return {
      id: ticketCategory.id,
      concertId: ticketCategory.concertId,
      name: ticketCategory.name,
      price: ticketCategory.price.toString(),
      totalQuantity: ticketCategory.totalQuantity,
      reservedQuantity: ticketCategory.reservedQuantity,
      soldQuantity: ticketCategory.soldQuantity,
      availableQuantity:
        ticketCategory.totalQuantity -
        ticketCategory.reservedQuantity -
        ticketCategory.soldQuantity,
      createdAt: ticketCategory.createdAt,
      updatedAt: ticketCategory.updatedAt,
    };
  }
}

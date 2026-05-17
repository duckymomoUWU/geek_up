import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DiscountType,
  Prisma,
  PrismaClient,
  Voucher,
  VoucherStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVoucherDto } from './dto/create-voucher.dto';
import { VoucherResponseDto } from './dto/voucher-response.dto';

type TransactionClient = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

export interface ValidateAndHoldVoucherParams {
  voucherCode: string;
  userId: string;
  bookingId: string;
  originalAmount: Prisma.Decimal | string | number;
  now?: Date;
  tx?: TransactionClient;
}

export interface HeldVoucherResult {
  voucherId: string;
  discountAmount: Prisma.Decimal;
  finalAmount: Prisma.Decimal;
}

@Injectable()
export class VouchersService {
  constructor(private readonly prisma: PrismaService) {}

  async createVoucher(dto: CreateVoucherDto): Promise<VoucherResponseDto> {
    this.validateVoucherRules(dto);

    try {
      const voucher = await this.prisma.voucher.create({
        data: {
          code: dto.code,
          discountType: dto.discountType,
          discountValue: dto.discountValue,
          maxUsage: dto.maxUsage,
          maxUsagePerUser: dto.maxUsagePerUser,
          startsAt: new Date(dto.startsAt),
          endsAt: new Date(dto.endsAt),
          status: dto.status ?? VoucherStatus.ACTIVE,
        },
      });

      return this.toVoucherResponse(voucher);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Voucher code already exists');
      }

      throw error;
    }
  }

  async findAll(): Promise<VoucherResponseDto[]> {
    const vouchers = await this.prisma.voucher.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return vouchers.map((voucher) => this.toVoucherResponse(voucher));
  }

  async validateAndHoldVoucher(
    params: ValidateAndHoldVoucherParams,
  ): Promise<HeldVoucherResult> {
    if (!params.tx) {
      return this.prisma.$transaction((tx) =>
        this.holdVoucherInTransaction(params, tx),
      );
    }

    return this.holdVoucherInTransaction(params, params.tx);
  }

  private async holdVoucherInTransaction(
    params: ValidateAndHoldVoucherParams,
    db: TransactionClient,
  ): Promise<HeldVoucherResult> {
    const now = params.now ?? new Date();
    const originalAmount = new Prisma.Decimal(params.originalAmount);

    const voucher = await db.voucher.findUnique({
      where: { code: params.voucherCode },
    });

    if (!voucher) {
      throw new NotFoundException('Voucher not found');
    }

    this.assertVoucherCanBeUsed(voucher, now);

    // This PostgreSQL transaction-scoped lock serializes attempts for the same
    // voucher/user pair, so maxUsagePerUser cannot be bypassed by concurrent
    // booking retries. Campaign-wide maxUsage is still protected by the guarded
    // atomic update below. The booking service should call this inside the same
    // Prisma transaction that creates the booking row.
    await db.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtext(${voucher.id}), hashtext(${params.userId}))
    `;

    const userUsageCount = await db.voucherUsage.count({
      where: {
        voucherId: voucher.id,
        userId: params.userId,
      },
    });

    if (userUsageCount >= voucher.maxUsagePerUser) {
      throw new BadRequestException('Voucher usage limit reached for user');
    }

    const updateResult = await db.voucher.updateMany({
      where: {
        id: voucher.id,
        usedCount: { lt: voucher.maxUsage },
      },
      data: {
        usedCount: { increment: 1 },
      },
    });

    if (updateResult.count !== 1) {
      throw new BadRequestException('Voucher usage limit reached');
    }

    try {
      await db.voucherUsage.create({
        data: {
          voucherId: voucher.id,
          userId: params.userId,
          bookingId: params.bookingId,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Booking already has voucher usage');
      }

      throw error;
    }

    const discountAmount = this.calculateDiscount(voucher, originalAmount);

    return {
      voucherId: voucher.id,
      discountAmount,
      finalAmount: originalAmount.minus(discountAmount),
    };
  }

  async releaseVoucherUsage(
    bookingId: string,
    tx?: TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    const usage = await db.voucherUsage.findUnique({
      where: { bookingId },
    });

    if (!usage) {
      return;
    }

    await db.voucherUsage.delete({
      where: { bookingId },
    });

    await db.voucher.update({
      where: { id: usage.voucherId },
      data: {
        usedCount: { decrement: 1 },
      },
    });
  }

  private validateVoucherRules(dto: CreateVoucherDto): void {
    const discountValue = new Prisma.Decimal(dto.discountValue);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (startsAt >= endsAt) {
      throw new BadRequestException('startsAt must be before endsAt');
    }

    if (
      dto.discountType === DiscountType.PERCENTAGE &&
      (discountValue.lessThan(1) || discountValue.greaterThan(100))
    ) {
      throw new BadRequestException(
        'Percentage discount must be between 1 and 100',
      );
    }

    if (
      dto.discountType === DiscountType.FIXED &&
      discountValue.lessThanOrEqualTo(0)
    ) {
      throw new BadRequestException('Fixed discount must be positive');
    }
  }

  private assertVoucherCanBeUsed(voucher: Voucher, now: Date): void {
    if (voucher.status !== VoucherStatus.ACTIVE) {
      throw new BadRequestException('Voucher is not active');
    }

    if (now < voucher.startsAt || now > voucher.endsAt) {
      throw new BadRequestException('Voucher is outside its active window');
    }

    if (voucher.usedCount >= voucher.maxUsage) {
      throw new BadRequestException('Voucher usage limit reached');
    }
  }

  private calculateDiscount(
    voucher: Voucher,
    originalAmount: Prisma.Decimal,
  ): Prisma.Decimal {
    if (voucher.discountType === DiscountType.PERCENTAGE) {
      return Prisma.Decimal.min(
        originalAmount,
        originalAmount.mul(voucher.discountValue).div(100),
      );
    }

    return Prisma.Decimal.min(originalAmount, voucher.discountValue);
  }

  private toVoucherResponse(voucher: Voucher): VoucherResponseDto {
    return {
      id: voucher.id,
      code: voucher.code,
      discountType: voucher.discountType,
      discountValue: voucher.discountValue.toString(),
      maxUsage: voucher.maxUsage,
      usedCount: voucher.usedCount,
      maxUsagePerUser: voucher.maxUsagePerUser,
      startsAt: voucher.startsAt,
      endsAt: voucher.endsAt,
      status: voucher.status,
      createdAt: voucher.createdAt,
      updatedAt: voucher.updatedAt,
    };
  }
}

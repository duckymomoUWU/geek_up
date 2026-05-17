import { ApiProperty } from '@nestjs/swagger';
import { DiscountType, VoucherStatus } from '@prisma/client';

export class VoucherResponseDto {
  @ApiProperty({ example: 'voucher-id' })
  id!: string;

  @ApiProperty({ example: 'FLASH10' })
  code!: string;

  @ApiProperty({ enum: DiscountType })
  discountType!: DiscountType;

  @ApiProperty({ example: '10' })
  discountValue!: string;

  @ApiProperty({ example: 200 })
  maxUsage!: number;

  @ApiProperty({ example: 0 })
  usedCount!: number;

  @ApiProperty({ example: 1 })
  maxUsagePerUser!: number;

  @ApiProperty({ example: '2026-07-01T00:00:00.000Z' })
  startsAt!: Date;

  @ApiProperty({ example: '2026-12-31T23:59:59.000Z' })
  endsAt!: Date;

  @ApiProperty({ enum: VoucherStatus })
  status!: VoucherStatus;

  @ApiProperty({ example: '2026-05-17T00:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-05-17T00:00:00.000Z' })
  updatedAt!: Date;
}

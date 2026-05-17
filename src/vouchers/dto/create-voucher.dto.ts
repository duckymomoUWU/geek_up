import { ApiProperty } from '@nestjs/swagger';
import { DiscountType, VoucherStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateVoucherDto {
  @ApiProperty({ example: 'FLASH10' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code!: string;

  @ApiProperty({ enum: DiscountType, example: DiscountType.PERCENTAGE })
  @IsEnum(DiscountType)
  discountType!: DiscountType;

  @ApiProperty({
    example: '10',
    description: 'Decimal amount represented as a string.',
  })
  @Matches(/^(0|[1-9]\d*)(\.\d{1,2})?$/)
  discountValue!: string;

  @ApiProperty({ example: 200, minimum: 1 })
  @IsInt()
  @Min(1)
  maxUsage!: number;

  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  maxUsagePerUser!: number;

  @ApiProperty({ example: '2026-07-01T00:00:00.000Z' })
  @IsDateString()
  startsAt!: string;

  @ApiProperty({ example: '2026-12-31T23:59:59.000Z' })
  @IsDateString()
  endsAt!: string;

  @ApiProperty({ enum: VoucherStatus, example: VoucherStatus.ACTIVE })
  @IsOptional()
  @IsEnum(VoucherStatus)
  status?: VoucherStatus;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BookingStatus } from '@prisma/client';

export class BookingResponseDto {
  @ApiProperty({ example: 'booking-id' })
  id!: string;

  @ApiProperty({ example: 'user-id' })
  userId!: string;

  @ApiProperty({ example: 'concert-id' })
  concertId!: string;

  @ApiProperty({ example: 'ticket-category-id' })
  ticketCategoryId!: string;

  @ApiPropertyOptional({ example: 'voucher-id' })
  voucherId!: string | null;

  @ApiProperty({ example: 2 })
  quantity!: number;

  @ApiProperty({ example: '3000000' })
  originalAmount!: string;

  @ApiProperty({ example: '300000' })
  discountAmount!: string;

  @ApiProperty({ example: '2700000' })
  finalAmount!: string;

  @ApiProperty({ enum: BookingStatus })
  status!: BookingStatus;

  @ApiProperty({ example: 'reserve-user-1-concert-1-001' })
  idempotencyKey!: string;

  @ApiProperty({ example: '2026-08-15T12:15:00.000Z' })
  expiresAt!: Date;

  @ApiProperty({ example: '2026-08-15T12:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-08-15T12:00:00.000Z' })
  updatedAt!: Date;
}

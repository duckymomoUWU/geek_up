import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty({ example: 'user-id-from-seed-or-database' })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ example: 'concert-id-from-list-concerts' })
  @IsString()
  @IsNotEmpty()
  concertId!: string;

  @ApiProperty({ example: 'ticket-category-id-from-ticket-categories' })
  @IsString()
  @IsNotEmpty()
  ticketCategoryId!: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({ example: 'FLASH10' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  voucherCode?: string;

  @ApiProperty({ example: 'reserve-user-1-concert-1-001' })
  @IsString()
  @IsNotEmpty()
  idempotencyKey!: string;
}

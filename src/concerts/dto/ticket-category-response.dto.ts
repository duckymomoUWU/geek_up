import { ApiProperty } from '@nestjs/swagger';

export class TicketCategoryResponseDto {
  @ApiProperty({ example: 'ticket-category-id' })
  id!: string;

  @ApiProperty({ example: 'concert-id' })
  concertId!: string;

  @ApiProperty({ example: 'VIP' })
  name!: string;

  @ApiProperty({ example: '1500000.00' })
  price!: string;

  @ApiProperty({ example: 150 })
  totalQuantity!: number;

  @ApiProperty({ example: 0 })
  reservedQuantity!: number;

  @ApiProperty({ example: 0 })
  soldQuantity!: number;

  @ApiProperty({ example: 150 })
  availableQuantity!: number;

  @ApiProperty({ example: '2026-05-17T00:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-05-17T00:00:00.000Z' })
  updatedAt!: Date;
}

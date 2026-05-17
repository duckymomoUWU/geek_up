import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTicketCategoryDto {
  @ApiProperty({ example: 'VIP' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty({
    example: '1500000',
    description: 'Decimal amount represented as a string.',
  })
  @Matches(/^(0|[1-9]\d*)(\.\d{1,2})?$/)
  price!: string;

  @ApiProperty({ example: 150, minimum: 1 })
  @IsInt()
  @Min(1)
  totalQuantity!: number;
}

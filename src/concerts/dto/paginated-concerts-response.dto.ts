import { ApiProperty } from '@nestjs/swagger';
import { ConcertResponseDto } from './concert-response.dto';

class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;

  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ example: 3 })
  totalPages!: number;
}

export class PaginatedConcertsResponseDto {
  @ApiProperty({ type: [ConcertResponseDto] })
  data!: ConcertResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

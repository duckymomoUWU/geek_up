import { ApiProperty } from '@nestjs/swagger';
import { ConcertStatus } from '@prisma/client';

export class ConcertResponseDto {
  @ApiProperty({ example: 'concert-id' })
  id!: string;

  @ApiProperty({ example: 'Indie Night Live' })
  title!: string;

  @ApiProperty({ example: 'An evening concert featuring local indie bands.' })
  description!: string;

  @ApiProperty({ example: 'Saigon Music Hall' })
  venue!: string;

  @ApiProperty({ example: '2026-08-15T12:00:00.000Z' })
  startTime!: Date;

  @ApiProperty({ enum: ConcertStatus })
  status!: ConcertStatus;

  @ApiProperty({ example: '2026-05-17T00:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-05-17T00:00:00.000Z' })
  updatedAt!: Date;
}

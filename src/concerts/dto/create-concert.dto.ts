import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateConcertDto {
  @ApiProperty({ example: 'Indie Night Live' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @ApiProperty({ example: 'An evening concert featuring local indie bands.' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiProperty({ example: 'Saigon Music Hall' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  venue!: string;

  @ApiProperty({ example: '2026-08-15T12:00:00.000Z' })
  @IsDateString()
  startTime!: string;
}

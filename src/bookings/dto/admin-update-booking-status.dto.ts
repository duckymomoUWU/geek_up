import { ApiProperty } from '@nestjs/swagger';
import { BookingStatus } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class AdminUpdateBookingStatusDto {
  @ApiProperty({ enum: BookingStatus, example: BookingStatus.CANCELLED })
  @IsEnum(BookingStatus)
  status!: BookingStatus;

  @ApiProperty({ example: 'Customer reported duplicate reservation.' })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

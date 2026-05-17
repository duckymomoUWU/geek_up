import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { BookingsService } from './bookings.service';
import { BookingResponseDto } from './dto/booking-response.dto';
import { CreateBookingDto } from './dto/create-booking.dto';

@ApiTags('Bookings')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @Throttle({
    default: {
      ttl: Number(process.env.BOOKING_RATE_LIMIT_TTL_MS ?? 60000),
      limit: Number(process.env.BOOKING_RATE_LIMIT_LIMIT ?? 20),
    },
  })
  @ApiCreatedResponse({ type: BookingResponseDto })
  create(@Body() dto: CreateBookingDto) {
    return this.bookingsService.createBooking(dto);
  }

  @Get(':id')
  @ApiOkResponse({ type: BookingResponseDto })
  findById(@Param('id') id: string) {
    return this.bookingsService.findById(id);
  }

  @Post(':id/pay')
  @ApiOkResponse({ type: BookingResponseDto })
  pay(@Param('id') id: string) {
    return this.bookingsService.payBooking(id);
  }

  @Post(':id/cancel')
  @ApiOkResponse({ type: BookingResponseDto })
  cancel(@Param('id') id: string) {
    return this.bookingsService.cancelBooking(id);
  }
}

import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { BookingsService } from './bookings.service';
import { AdminBookingsQueryDto } from './dto/admin-bookings-query.dto';
import { AdminUpdateBookingStatusDto } from './dto/admin-update-booking-status.dto';
import { BookingResponseDto } from './dto/booking-response.dto';
import { PaginatedBookingsResponseDto } from './dto/paginated-bookings-response.dto';

@ApiTags('Admin Bookings')
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @ApiOkResponse({ type: PaginatedBookingsResponseDto })
  findAll(@Query() query: AdminBookingsQueryDto) {
    return this.bookingsService.findAllForAdmin(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: BookingResponseDto })
  findById(@Param('id') id: string) {
    return this.bookingsService.findById(id);
  }

  @Patch(':id/status')
  @ApiOkResponse({ type: BookingResponseDto })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: AdminUpdateBookingStatusDto,
  ) {
    return this.bookingsService.updateStatusManually(id, dto);
  }
}

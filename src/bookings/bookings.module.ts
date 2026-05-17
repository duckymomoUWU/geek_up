import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { VouchersModule } from '../vouchers/vouchers.module';
import { AdminBookingsController } from './admin-bookings.controller';
import { BookingExpirationService } from './booking-expiration.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [PrismaModule, VouchersModule],
  controllers: [BookingsController, AdminBookingsController],
  providers: [BookingsService, BookingExpirationService],
})
export class BookingsModule {}

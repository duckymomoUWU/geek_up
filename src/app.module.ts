import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BookingsModule } from './bookings/bookings.module';
import { ConcertsModule } from './concerts/concerts.module';
import { HealthModule } from './health/health.module';
import { VouchersModule } from './vouchers/vouchers.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.RATE_LIMIT_TTL_MS ?? 60000),
        limit: Number(process.env.RATE_LIMIT_DEFAULT_LIMIT ?? 120),
      },
    ]),
    HealthModule,
    ConcertsModule,
    VouchersModule,
    BookingsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}

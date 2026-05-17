import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminConcertsController } from './controllers/admin-concerts.controller';
import { ConcertsController } from './controllers/concerts.controller';
import { ConcertsService } from './concerts.service';

@Module({
  imports: [
    CacheModule.register({
      ttl: Number(process.env.CONCERTS_CACHE_TTL_MS ?? 30000),
      max: Number(process.env.CONCERTS_CACHE_MAX_ITEMS ?? 100),
    }),
    PrismaModule,
  ],
  controllers: [ConcertsController, AdminConcertsController],
  providers: [ConcertsService],
})
export class ConcertsModule {}

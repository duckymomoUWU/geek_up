import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminVouchersController } from './controllers/admin-vouchers.controller';
import { VouchersService } from './vouchers.service';

@Module({
  imports: [PrismaModule],
  controllers: [AdminVouchersController],
  providers: [VouchersService],
  exports: [VouchersService],
})
export class VouchersModule {}

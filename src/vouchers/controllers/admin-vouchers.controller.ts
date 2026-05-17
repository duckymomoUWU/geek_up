import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CreateVoucherDto } from '../dto/create-voucher.dto';
import { VoucherResponseDto } from '../dto/voucher-response.dto';
import { VouchersService } from '../vouchers.service';

@ApiTags('Vouchers')
@Controller('admin/vouchers')
export class AdminVouchersController {
  constructor(private readonly vouchersService: VouchersService) {}

  @Post()
  @ApiCreatedResponse({ type: VoucherResponseDto })
  create(@Body() dto: CreateVoucherDto) {
    return this.vouchersService.createVoucher(dto);
  }

  @Get()
  @ApiOkResponse({ type: [VoucherResponseDto] })
  findAll() {
    return this.vouchersService.findAll();
  }
}

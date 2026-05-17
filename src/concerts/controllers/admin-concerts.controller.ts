import { Body, Controller, Param, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ConcertsService } from '../concerts.service';
import { ConcertResponseDto } from '../dto/concert-response.dto';
import { CreateConcertDto } from '../dto/create-concert.dto';
import { CreateTicketCategoryDto } from '../dto/create-ticket-category.dto';
import { TicketCategoryResponseDto } from '../dto/ticket-category-response.dto';

@ApiTags('Admin Concerts')
@Controller('admin/concerts')
export class AdminConcertsController {
  constructor(private readonly concertsService: ConcertsService) {}

  @Post()
  @ApiCreatedResponse({ type: ConcertResponseDto })
  create(@Body() dto: CreateConcertDto) {
    return this.concertsService.createConcert(dto);
  }

  @Patch(':id/publish')
  @ApiOkResponse({ type: ConcertResponseDto })
  publish(@Param('id') id: string) {
    return this.concertsService.publishConcert(id);
  }

  @Post(':id/ticket-categories')
  @ApiCreatedResponse({ type: TicketCategoryResponseDto })
  createTicketCategory(
    @Param('id') id: string,
    @Body() dto: CreateTicketCategoryDto,
  ) {
    return this.concertsService.createTicketCategory(id, dto);
  }
}

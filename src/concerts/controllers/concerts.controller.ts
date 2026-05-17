import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ConcertsService } from '../concerts.service';
import { PaginatedConcertsResponseDto } from '../dto/paginated-concerts-response.dto';
import { PaginationQueryDto } from '../dto/pagination-query.dto';
import { ConcertResponseDto } from '../dto/concert-response.dto';
import { TicketCategoryResponseDto } from '../dto/ticket-category-response.dto';

@ApiTags('Concerts')
@Controller('concerts')
export class ConcertsController {
  constructor(private readonly concertsService: ConcertsService) {}

  @Get()
  @ApiOkResponse({ type: PaginatedConcertsResponseDto })
  findPublished(@Query() query: PaginationQueryDto) {
    return this.concertsService.findPublished(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: ConcertResponseDto })
  findPublishedById(@Param('id') id: string) {
    return this.concertsService.findPublishedById(id);
  }

  @Get(':id/ticket-categories')
  @ApiOkResponse({ type: [TicketCategoryResponseDto] })
  findTicketCategories(@Param('id') id: string) {
    return this.concertsService.findTicketCategoriesForPublishedConcert(id);
  }
}

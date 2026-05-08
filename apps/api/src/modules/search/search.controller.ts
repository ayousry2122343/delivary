import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { SearchService } from './search.service';
import { SearchQueryDto, PopularQueryDto } from './dto/search.dto';

@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Unified search across vendors and products' })
  async unifiedSearch(@Query() query: SearchQueryDto) {
    return { data: await this.search.search(query) };
  }

  @Get('vendors')
  @ApiOperation({ summary: 'Search vendors' })
  async searchVendors(@Query() query: SearchQueryDto) {
    const result = await this.search.searchVendors(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('products')
  @ApiOperation({ summary: 'Search products' })
  async searchProducts(@Query() query: SearchQueryDto) {
    const result = await this.search.searchProducts(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('popular')
  @ApiOperation({ summary: 'Popular and featured vendors' })
  async popular(@Query() query: PopularQueryDto) {
    return { data: await this.search.popular(query) };
  }
}

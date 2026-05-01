import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SkipTenantContext } from '../../common/decorators/skip-tenant-context.decorator';
import { CountriesService } from './services/countries.service';
import { CountryResponseDto } from './dto/country.dto';

@ApiTags('geography')
@Controller('geography')
export class GeographyController {
  constructor(private readonly countries: CountriesService) {}

  @Public()
  @SkipTenantContext()
  @Get('countries')
  @ApiOperation({ summary: 'List all active countries' })
  async listCountries(): Promise<CountryResponseDto[]> {
    return this.countries.listActive();
  }
}

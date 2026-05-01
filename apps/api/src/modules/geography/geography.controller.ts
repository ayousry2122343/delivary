import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SkipTenantContext } from '../../common/decorators/skip-tenant-context.decorator';
import { CountriesService } from './services/countries.service';
import { CitiesService } from './services/cities.service';
import { CountryResponseDto } from './dto/country.dto';
import { CityResponseDto } from './dto/city.dto';

@ApiTags('geography')
@Controller('geography')
export class GeographyController {
  constructor(
    private readonly countries: CountriesService,
    private readonly cities: CitiesService,
  ) {}

  @Public()
  @SkipTenantContext()
  @Get('countries')
  @ApiOperation({ summary: 'List all active countries' })
  async listCountries(): Promise<CountryResponseDto[]> {
    return this.countries.listActive();
  }

  @Public()
  @SkipTenantContext()
  @Get('countries/:code/cities')
  @ApiOperation({ summary: 'List cities in a country' })
  async listCities(@Param('code') code: string): Promise<CityResponseDto[]> {
    return this.cities.listByCountry(code);
  }
}

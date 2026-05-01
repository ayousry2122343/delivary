import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SkipTenantContext } from '../../common/decorators/skip-tenant-context.decorator';
import { CountriesService } from './services/countries.service';
import { CitiesService } from './services/cities.service';
import { DeliveryZonesService } from './services/delivery-zones.service';
import { CountryResponseDto } from './dto/country.dto';
import { CityResponseDto } from './dto/city.dto';
import { ZoneCheckQuery, ZoneCheckResponseDto } from './dto/zone-check.dto';

@ApiTags('geography')
@Controller('geography')
export class GeographyController {
  constructor(
    private readonly countries: CountriesService,
    private readonly cities: CitiesService,
    private readonly zones: DeliveryZonesService,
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

  @Public()
  @SkipTenantContext()
  @Get('zones/check')
  @ApiOperation({ summary: 'Check if a point falls within an active delivery zone' })
  @ApiResponse({ status: 200, type: ZoneCheckResponseDto })
  async checkZone(@Query() query: ZoneCheckQuery): Promise<ZoneCheckResponseDto> {
    const zone = await this.zones.findContainingZone(query.lat, query.lng);
    if (!zone) return { inZone: false, zone: null };
    return {
      inZone: true,
      zone: {
        id: zone.id,
        code: zone.code,
        nameEn: zone.nameEn,
        nameAr: zone.nameAr,
        cityCode: zone.cityCode,
        countryCode: zone.countryCode,
        baseDeliveryFee: zone.baseDeliveryFee,
        minOrderValue: zone.minOrderValue,
        surgeMultiplier: zone.surgeMultiplier,
      },
    };
  }
}

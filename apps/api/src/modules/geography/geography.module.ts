import { Module } from '@nestjs/common';
import { GeographyController } from './geography.controller';
import { CountriesService } from './services/countries.service';
import { CitiesService } from './services/cities.service';
import { DeliveryZonesService } from './services/delivery-zones.service';

@Module({
  controllers: [GeographyController],
  providers: [CountriesService, CitiesService, DeliveryZonesService],
  exports: [CountriesService, CitiesService, DeliveryZonesService],
})
export class GeographyModule {}

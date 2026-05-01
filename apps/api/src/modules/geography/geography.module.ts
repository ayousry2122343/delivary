import { Module } from '@nestjs/common';
import { GeographyController } from './geography.controller';
import { CountriesService } from './services/countries.service';
import { CitiesService } from './services/cities.service';

@Module({
  controllers: [GeographyController],
  providers: [CountriesService, CitiesService],
  exports: [CountriesService, CitiesService],
})
export class GeographyModule {}

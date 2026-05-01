import { Module } from '@nestjs/common';
import { GeographyController } from './geography.controller';
import { CountriesService } from './services/countries.service';

@Module({
  controllers: [GeographyController],
  providers: [CountriesService],
  exports: [CountriesService],
})
export class GeographyModule {}

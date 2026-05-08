import { Module } from '@nestjs/common';
import { CustomersController } from './customers.controller';
import { AddressesService } from './services/addresses.service';
import { FavoritesService } from './services/favorites.service';

@Module({
  controllers: [CustomersController],
  providers: [AddressesService, FavoritesService],
  exports: [AddressesService, FavoritesService],
})
export class CustomersModule {}

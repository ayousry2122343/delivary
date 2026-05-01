import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AdminTenantsController } from './admin-tenants.controller';
import { AdminZonesController } from './admin-zones.controller';
import { GeographyModule } from '../geography/geography.module';

@Module({
  imports: [PassportModule.register({ defaultStrategy: 'jwt' }), GeographyModule],
  controllers: [AdminTenantsController, AdminZonesController],
})
export class AdminModule {}

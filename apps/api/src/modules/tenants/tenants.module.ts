import { Global, Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { TenantsService } from './tenants.service';
import { TenantUsageService } from './tenant-usage.service';
import { TenantsController } from './tenants.controller';

@Global()
@Module({
  imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
  controllers: [TenantsController],
  providers: [TenantsService, TenantUsageService],
  exports: [TenantsService, TenantUsageService],
})
export class TenantsModule {}

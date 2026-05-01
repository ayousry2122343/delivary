import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AdminTenantsController } from './admin-tenants.controller';

@Module({
  imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
  controllers: [AdminTenantsController],
})
export class AdminModule {}

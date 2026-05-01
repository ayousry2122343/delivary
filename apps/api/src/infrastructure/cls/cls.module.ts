import { Module } from '@nestjs/common';
import { ClsModule } from 'nestjs-cls';
import { TenantContextService } from './tenant-context.service';

@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true, generateId: true },
    }),
  ],
  providers: [TenantContextService],
  exports: [ClsModule, TenantContextService],
})
export class AppClsModule {}

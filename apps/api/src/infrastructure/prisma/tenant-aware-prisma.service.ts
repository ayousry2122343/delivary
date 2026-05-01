import { Injectable, OnModuleInit } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from './prisma.service';
import { buildTenantAwareExtension } from './tenant-aware.extension';

@Injectable()
export class TenantAwarePrismaService implements OnModuleInit {
  private extended!: ReturnType<PrismaService['$extends']>;

  constructor(
    private readonly base: PrismaService,
    private readonly cls: ClsService,
  ) {}

  onModuleInit() {
    this.extended = this.base.$extends(buildTenantAwareExtension(this.cls));
  }

  /** Returns the tenant-aware Prisma client for use in queries. */
  get client() {
    return this.extended;
  }
}

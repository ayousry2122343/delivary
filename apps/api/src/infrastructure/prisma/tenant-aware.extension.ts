import { Prisma } from '@prisma/client';
import type { ClsService } from 'nestjs-cls';

/**
 * Models that have a `tenantId` column. Updates/finds will be auto-scoped.
 * Add new models here as they're created.
 */
export const TENANT_SCOPED_MODELS: ReadonlyArray<Prisma.ModelName> = [
  'User',
  'RefreshToken',
  'DeviceToken',
  'OtpChallenge',
  'TenantUsage',
  // 'Tenant' is NOT scoped — that's the entity itself
  // 'Country' is NOT scoped — global geography reference
  // 'TenantCountry' is auto-scoped via tenantId composite key
  // 'TenantPlan' is NOT scoped — global plan catalog
  // 'TenantSubscription' has tenantId and is scoped
  // 'TenantInvoice' is scoped via subscription -> tenant
];

/**
 * Build a Prisma $extends client extension that auto-injects tenantId from CLS.
 * If no tenantId in CLS (e.g., super-admin context, seed scripts), the extension
 * is a no-op for that request.
 */
export function buildTenantAwareExtension(cls: ClsService) {
  return Prisma.defineExtension({
    name: 'tenantAware',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          // Skip if model is not tenant-scoped
          if (!model || !TENANT_SCOPED_MODELS.includes(model as Prisma.ModelName)) {
            return query(args);
          }
          const tenantId = cls.isActive() ? cls.get<string | undefined>('tenantId') : undefined;
          if (!tenantId) {
            // No tenant context — pass through (e.g., seed, super-admin)
            return query(args);
          }
          // Inject tenantId based on operation.
          // NOTE: Prisma 6's typed `$allOperations` union excludes write ops with
          // shape-specific args (create / createMany / upsert). We widen to string so
          // we can handle them in one place; runtime behavior is unchanged.
          const a = args as Record<string, unknown>;
          const op = operation as string;
          switch (op) {
            case 'findUnique':
            case 'findUniqueOrThrow':
              // Cannot add to where; rely on DB RLS for unique-by-id queries
              break;
            case 'findFirst':
            case 'findFirstOrThrow':
            case 'findMany':
            case 'count':
            case 'aggregate':
            case 'groupBy':
              a.where = { ...((a.where as object | undefined) ?? {}), tenantId };
              break;
            case 'create':
              a.data = { ...((a.data as object | undefined) ?? {}), tenantId };
              break;
            case 'createMany':
              if (Array.isArray(a.data)) {
                a.data = (a.data as object[]).map((d) => ({ ...d, tenantId }));
              }
              break;
            case 'update':
            case 'updateMany':
            case 'updateManyAndReturn':
            case 'delete':
            case 'deleteMany':
              a.where = { ...((a.where as object | undefined) ?? {}), tenantId };
              break;
            case 'upsert':
              a.where = { ...((a.where as object | undefined) ?? {}), tenantId };
              a.create = { ...((a.create as object | undefined) ?? {}), tenantId };
              break;
          }
          return query(a);
        },
      },
    },
  });
}

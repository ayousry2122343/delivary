import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { LoggingModule } from './infrastructure/logging/logging.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { AppClsModule } from './infrastructure/cls/cls.module';
import { HealthModule } from './modules/health/health.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { SaasModule } from './modules/saas/saas.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { TenantResolverMiddleware } from './modules/tenants/tenant-resolver.middleware';
import { GeographyModule } from './modules/geography/geography.module';
import { VendorsModule } from './modules/vendors/vendors.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CustomersModule } from './modules/customers/customers.module';
import { CartModule } from './modules/cart/cart.module';
import { OrdersModule } from './modules/orders/orders.module';
import { DriversModule } from './modules/drivers/drivers.module';
import { DispatchModule } from './modules/dispatch/dispatch.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { PromotionsModule } from './modules/promotions/promotions.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SearchModule } from './modules/search/search.module';
import { ComplianceModule } from './modules/compliance/compliance.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { SupportChatModule } from './modules/support-chat/support-chat.module';
import { EmailTemplatesModule } from './modules/email-templates/email-templates.module';
import { BannersModule } from './modules/banners/banners.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { PharmacyModule } from './modules/pharmacy/pharmacy.module';
import { QuickCommerceModule } from './modules/quick-commerce/quick-commerce.module';
import { CorporateModule } from './modules/corporate/corporate.module';
import { CommonModule } from './common/common.module';
import { AppThrottleModule } from './common/throttle/throttle.module';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    LoggingModule,
    AppClsModule,
    PrismaModule,
    RedisModule,
    CommonModule,
    AppThrottleModule,
    ScheduleModule.forRoot(),
    HealthModule,
    TenantsModule,
    AuthModule,
    SaasModule,
    AdminModule,
    GeographyModule,
    VendorsModule,
    CatalogModule,
    CustomersModule,
    CartModule,
    OrdersModule,
    DriversModule,
    DispatchModule,
    RealtimeModule,
    PaymentsModule,
    WalletModule,
    PromotionsModule,
    ReviewsModule,
    NotificationsModule,
    SearchModule,
    ComplianceModule,
    AnalyticsModule,
    TicketsModule,
    SupportChatModule,
    EmailTemplatesModule,
    BannersModule,
    CampaignsModule,
    PharmacyModule,
    QuickCommerceModule,
    CorporateModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantResolverMiddleware).forRoutes('*');
  }
}

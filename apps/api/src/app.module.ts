import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { AuthGuard, AuthModule } from "@thallesp/nestjs-better-auth";
import { ZodSerializerInterceptor, ZodValidationPipe } from "nestjs-zod";

import { AnalyticsModule } from "./analytics/analytics.module";
import { AuthEmailModule } from "./auth/auth-email.module";
import { AuthEmailQueue } from "./auth/auth-email.queue";
import { createAuth } from "./auth/auth.config";
import { forwardClientIp } from "./auth/client-ip";
import { InitialAdminService } from "./auth/initial-admin.service";
import { selectSmsSender } from "./auth/sms/select-sms-sender";
import { CarriersModule } from "./carriers/carriers.module";
import { ApiExceptionFilter } from "./common/filters/api-exception.filter";
import { CoreClsModule } from "./core/cls/cls.module";
import { CoreDatabaseModule } from "./core/database/database.module";
import { DATABASE_CONNECTION } from "./core/database/database.provider";
import type { DatabaseService } from "./core/database/database.provider";
import { CoreHealthModule } from "./core/health/health.module";
import { CoreIdempotencyModule } from "./core/idempotency/idempotency.module";
import { CoreLoggerModule } from "./core/logger/logger.module";
import { CoreOrganizationLockModule } from "./core/organization-lock/organization-lock.module";
import { CoreOutboxModule } from "./core/outbox/outbox.module";
import { CoreQueueModule } from "./core/queue/queue.module";
import { CoreRedisModule } from "./core/redis/redis.module";
import { CoreStorageModule } from "./core/storage/storage.module";
import { CoreThrottlerModule } from "./core/throttler/throttler.module";
import { CustomersModule } from "./customers/customers.module";
import { DeliveriesModule } from "./deliveries/deliveries.module";
import { DeliveryDocumentsModule } from "./deliveries/documents/delivery-documents.module";
import { DeliveryMessagesModule } from "./deliveries/messages/delivery-messages.module";
import { ProofModule } from "./deliveries/proof/proof.module";
import { DriverModule } from "./driver/driver.module";
import { env } from "./env";
import { GeocodingWorkerModule } from "./geocoding/geocoding-worker.module";
import { LegalModule } from "./legal/legal.module";
import { MembersModule } from "./members/members.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { OrganizationsModule } from "./organizations/organizations.module";
import { RosterDriversModule } from "./roster-drivers/roster-drivers.module";
import { CustomerScopeModule } from "./teams/customer-scope/customer-scope.module";
import { InvitationGrantsService } from "./teams/invitation-grants/invitation-grants.service";
import { TeamsModule } from "./teams/teams.module";
import { AccountDeletionModule } from "./users/account-deletion/account-deletion.module";
import { UsersModule } from "./users/users.module";
import { ZonesModule } from "./zones/zones.module";

@Module({
  imports: [
    CoreClsModule,
    CoreLoggerModule,
    CoreThrottlerModule,
    CoreIdempotencyModule,
    CoreDatabaseModule,
    CoreOutboxModule,
    CoreRedisModule,
    CoreQueueModule,
    CoreStorageModule,
    CoreHealthModule,
    CoreOrganizationLockModule,
    CustomerScopeModule,
    AuthModule.forRootAsync({
      imports: [AuthEmailModule, TeamsModule],
      inject: [DATABASE_CONNECTION, AuthEmailQueue, InvitationGrantsService],
      disableGlobalAuthGuard: true,
      useFactory: (
        database: DatabaseService,
        emails: AuthEmailQueue,
        invitationGrants: InvitationGrantsService
      ) => ({
        auth: createAuth({
          database,
          emails,
          invitationGrants,
          smsSender: selectSmsSender({
            nodeEnv: env.NODE_ENV,
            provider: env.SMS_PROVIDER,
          }),
        }),
        disableTrustedOriginsCors: true, // CORS is configured by the application.
        // Better Auth rate-limits by the address Express resolved from TRUST_PROXY.
        middleware: (request, _response, next) => {
          forwardClientIp(request, next);
        },
      }),
    }),
    UsersModule,
    OrganizationsModule,
    MembersModule,
    DeliveriesModule,
    ProofModule,
    DeliveryDocumentsModule,
    DeliveryMessagesModule,
    DriverModule,
    CustomersModule,
    TeamsModule,
    GeocodingWorkerModule,
    CarriersModule,
    RosterDriversModule,
    ZonesModule,
    AnalyticsModule,
    NotificationsModule,
    LegalModule,
    AccountDeletionModule,
  ],
  providers: [
    // Bootstrap concern rather than a slice: it spans the auth and users
    // modules, so it belongs to neither.
    InitialAdminService,
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ZodSerializerInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: ApiExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}

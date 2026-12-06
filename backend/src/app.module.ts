import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { CommonAuthModule } from './common/common-auth.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { HealthModule } from './common/health/health.module';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { RequestIdMiddleware, type RequestWithId } from './common/middleware/request-id.middleware';
import { validateEnv } from './config/env.schema';
import { DatabaseModule } from './infrastructure/database/database.module';
import { ArbitrationDisputesModule } from './modules/arbitration-disputes/arbitration-disputes.module';
import { AuditObservabilityModule } from './modules/audit-observability/audit-observability.module';
import { AuthRbacModule } from './modules/auth-rbac/auth-rbac.module';
import { CheckinsEvidenceModule } from './modules/checkins-evidence/checkins-evidence.module';
import { ClauseRulesModule } from './modules/clause-rules/clause-rules.module';
import { ClauseScannerModule } from './modules/clause-scanner/clause-scanner.module';
import { EscrowLedgerModule } from './modules/escrow-ledger/escrow-ledger.module';
import { NotificationsInappModule } from './modules/notifications-inapp/notifications-inapp.module';
import { PactTemplatesModule } from './modules/pact-templates/pact-templates.module';
import { PactsLifecycleModule } from './modules/pacts-lifecycle/pacts-lifecycle.module';
import { SettlementSchedulerModule } from './modules/settlement-scheduler/settlement-scheduler.module';
import { UsersProfilesModule } from './modules/users-profiles/users-profiles.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env['NODE_ENV'] === 'production' ? 'info' : 'debug',
        customProps: (req) => ({
          requestId: (req as RequestWithId).requestId ?? 'unknown',
        }),
        redact: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.body.password',
          'req.body.refreshToken',
          '*.password',
          '*.refreshToken',
        ],
        transport:
          process.env['NODE_ENV'] !== 'production'
            ? { target: 'pino-pretty', options: { singleLine: true } }
            : undefined,
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    ScheduleModule.forRoot(),
    DatabaseModule,
    CommonAuthModule,
    HealthModule,
    AuthRbacModule,
    UsersProfilesModule,
    EscrowLedgerModule,
    ClauseRulesModule,
    ClauseScannerModule,
    PactTemplatesModule,
    PactsLifecycleModule,
    NotificationsInappModule,
    AuditObservabilityModule,
    CheckinsEvidenceModule,
    ArbitrationDisputesModule,
    SettlementSchedulerModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseEnvelopeInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}

import { Module } from '@nestjs/common';
import { AUTH_REPOSITORY } from './application/ports/auth.repository.port';
import { AuthService } from './application/use-cases/auth.service';
import { DrizzleAuthRepository } from './infrastructure/drizzle-auth.repository';
import { AuthController } from './presentation/auth.controller';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: AUTH_REPOSITORY,
      useClass: DrizzleAuthRepository,
    },
  ],
  exports: [AuthService],
})
export class AuthRbacModule {}

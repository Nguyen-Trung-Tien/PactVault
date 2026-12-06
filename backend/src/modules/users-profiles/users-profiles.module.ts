import { Module } from '@nestjs/common';
import { USERS_REPOSITORY } from './application/ports/users.repository.port';
import { UsersService } from './application/use-cases/users.service';
import { DrizzleUsersRepository } from './infrastructure/drizzle-users.repository';
import { UsersController } from './presentation/users.controller';

@Module({
  controllers: [UsersController],
  providers: [
    UsersService,
    {
      provide: USERS_REPOSITORY,
      useClass: DrizzleUsersRepository,
    },
  ],
  exports: [UsersService],
})
export class UsersProfilesModule {}

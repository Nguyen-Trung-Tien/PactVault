import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { UsersService } from '../application/use-cases/users.service';
import { AdminListUsersQueryDto, AdminUpdateUserRoleDto, UpdateMeDto } from './dto/users.dto';

@ApiTags('Users')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('users/me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  async getMe(@CurrentUser() user: AuthUser) {
    return this.usersService.getMe(user.userId);
  }

  @Patch('users/me')
  @ApiOperation({ summary: 'Update authenticated user profile' })
  async updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.usersService.updateMe(user.userId, dto);
  }

  @Get('admin/users')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'List all users (SUPER_ADMIN only)' })
  async adminListUsers(@Query() query: AdminListUsersQueryDto) {
    return this.usersService.adminListUsers(query);
  }

  @Patch('admin/users/:id/role')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Update user role or active status (SUPER_ADMIN only)' })
  async adminUpdateUserRole(
    @Param('id', new ParseUUIDPipe()) userId: string,
    @Body() dto: AdminUpdateUserRoleDto,
  ) {
    return this.usersService.adminUpdateUserRole(userId, dto);
  }
}

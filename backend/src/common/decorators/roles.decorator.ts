import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../types/auth-user.type';

export const ROLES_KEY = 'pactvault:roles';

export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);

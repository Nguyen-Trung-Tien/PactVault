import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'pactvault:is_public';
export const IS_OPTIONAL_AUTH_KEY = 'pactvault:is_optional_auth';

export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

export const OptionalAuth = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

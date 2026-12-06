import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';
import type { EnvConfig } from '../../config/env.schema';
import { IS_OPTIONAL_AUTH_KEY, IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AppException } from '../exceptions/app.exception';
import type { AuthUser, RequestWithUser, UserRole } from '../types/auth-user.type';

interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  type?: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const isOptional = this.reflector.getAllAndOverride<boolean>(IS_OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request.headers.authorization);

    if (!token) {
      if (isOptional) {
        return true;
      }
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    try {
      const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
      if (payload.type && payload.type !== 'access') {
        throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
      }

      const authUser: AuthUser = {
        userId: payload.sub,
        email: payload.email,
        role: payload.role,
      };
      request.user = authUser;
      return true;
    } catch (err: unknown) {
      if (err instanceof AppException) {
        throw err;
      }
      if (err instanceof TokenExpiredError) {
        if (isOptional) {
          return true;
        }
        throw new AppException('AUTH_TOKEN_EXPIRED', HttpStatus.UNAUTHORIZED);
      }
      if (isOptional) {
        return true;
      }
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }
  }

  private extractBearerToken(header?: string): string | null {
    if (!header) {
      return null;
    }
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return null;
    }
    return token;
  }
}

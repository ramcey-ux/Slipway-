import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

export interface SessionTokenPayload {
  sub: string;
  companyId: string;
  email: string;
  fullName: string;
  permissions: string[];
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const cookieName = process.env.COOKIE_NAME ?? 'slipways_session';
    const token = request.cookies?.[cookieName];
    if (!token) {
      throw new UnauthorizedException('Not authenticated');
    }

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET as string) as SessionTokenPayload;
      const user: AuthenticatedUser = {
        id: payload.sub,
        companyId: payload.companyId,
        email: payload.email,
        fullName: payload.fullName,
        permissions: payload.permissions,
      };
      request.user = user;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
  }
}

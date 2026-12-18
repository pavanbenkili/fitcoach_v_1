import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../db/entities';

export interface AuthUser {
  id: string;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
}

/** Reads "Authorization: Bearer <token>", verifies it, and attaches req.user. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException('Please sign in');
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; email: string }>(token);
      const user = await this.users.findOneBy({ id: payload.sub });
      if (!user) throw new Error('user missing');
      if (!user.isActive) {
        throw new ForbiddenException('Your account is not active. Ask an admin to activate it.');
      }
      req.user = {
        id: user.id,
        email: user.email,
        isAdmin: !!user.isAdmin,
        isActive: !!user.isActive,
      } satisfies AuthUser;
      return true;
    } catch (e) {
      if (e instanceof ForbiddenException) throw e;
      throw new UnauthorizedException('Your session expired, please sign in again');
    }
  }
}

/**
 * Use with AuthGuard: `@UseGuards(AuthGuard, AdminGuard)`.
 * Requires req.user.isAdmin from AuthGuard.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (!req.user?.isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
    return true;
  }
}

/** Use `@CurrentUser() user` in a controller method to get the signed-in user. */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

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
import { User, WorkoutSession } from '../db/entities';

export interface AuthUser {
  id: string;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
  /** Set when a trainer is making this request for one of their users. */
  byTrainer?: boolean;
}

/** API areas that hold a person's training. A linked trainer owns changes to these. */
const TRAINING = ['profile', 'plans', 'workouts', 'exercises', 'agent'];
const TRAINER_MAY_OPEN = ['profile', 'plans', 'workouts', 'exercises', 'progress'];

/** Reads "Authorization: Bearer <token>", verifies it, and attaches req.user. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(WorkoutSession) private readonly sessions: Repository<WorkoutSession>,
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

      // Express matches paths without regard to case, so compare in lower case.
      const path = String(req.path).toLowerCase().replace(/\/+$/, '');
      const area = path.split('/')[1] ?? '';
      const reading = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
      const traineeId = req.headers['x-trainee-id'];
      if (traineeId) {
        // A trainer working on one of their own users: the request then runs as that user.
        const trainee = user.isTrainer
          ? await this.users.findOneBy({ id: String(traineeId), trainerId: user.id })
          : null;
        if (!trainee) throw new ForbiddenException('This user is not training under you');
        if (!TRAINER_MAY_OPEN.includes(area) && !(path === '/me' && reading)) {
          throw new ForbiddenException('A trainer cannot do this for a user');
        }
        req.user = { id: trainee.id, email: trainee.email, isAdmin: false, isActive: true, byTrainer: true } satisfies AuthUser;
      } else if (
        user.trainerId && !reading && TRAINING.includes(area) &&
        // Only while the trainer is running a workout; otherwise the user edits as usual.
        (await this.sessions.existsBy({ userId: user.id, status: 'in_progress', trainerRun: true }))
      ) {
        throw new ForbiddenException('Your trainer is running your workout. You can view only until it ends.');
      }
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

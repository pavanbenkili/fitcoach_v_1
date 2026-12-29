import { CallHandler, Controller, Get, Injectable, NestInterceptor, ExecutionContext, Module, Req, Res, UseGuards } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { from, Observable, Subject } from 'rxjs';
import { mergeMap, tap } from 'rxjs/operators';
import { In, Repository } from 'typeorm';
import { AuthModule } from '../auth/auth.module';
import { User } from '../db/entities';
import { AuthGuard, CurrentUser, type AuthUser } from './auth.guard';

/**
 * Tells open screens that something changed, so they do not have to keep asking.
 * Kept in memory: run one API process (with several, each would only see its own changes).
 */
@Injectable()
export class LiveBus {
  readonly changes = new Subject<Set<string>>();
}

const WATCHED = /^\/(workouts|plans|profile|trainer|me)(\/|$)/i;

@Injectable()
class LiveInterceptor implements NestInterceptor {
  constructor(
    private readonly bus: LiveBus,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !WATCHED.test(req.path) || !req.user) return next.handle();

    // The people involved: who asked, and the user a trainer is working on.
    const ids = new Set<string>([req.user.id]);
    if (req.user.byTrainer) ids.add(String(req.headers['x-trainee-id']));
    if (/^\/trainer\/trainees\//i.test(req.path)) ids.add(String(req.params.id));

    // Look up trainers before and after, because a link may be made or ended by this request.
    return from(this.trainersOf(ids)).pipe(
      mergeMap((before) =>
        next.handle().pipe(
          tap((result: any) => {
            if (/^\/trainer\/trainees\/?$/i.test(req.path) && result?.id) ids.add(result.id);
            void this.trainersOf(ids)
              .then((after) => this.bus.changes.next(new Set([...ids, ...before, ...after])))
              .catch(() => {});
          }),
        ),
      ),
    );
  }

  private async trainersOf(ids: Set<string>) {
    const rows = await this.users.findBy({ id: In([...ids]) });
    return rows.map((u) => u.trainerId).filter((id): id is string => !!id);
  }
}

/** One long-open request per screen; a line is sent only when something changes. */
@Controller('live')
@UseGuards(AuthGuard)
class LiveController {
  constructor(private readonly bus: LiveBus) {}

  @Get()
  stream(@CurrentUser() user: AuthUser, @Req() req: Request, @Res() res: Response) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // nginx must pass each line on at once
    });
    res.write(': connected\n\n');
    const sub = this.bus.changes.subscribe((ids) => {
      if (ids.has(user.id)) res.write('data: changed\n\n');
    });
    const beat = setInterval(() => res.write(': ok\n\n'), 25_000);
    req.on('close', () => {
      clearInterval(beat);
      sub.unsubscribe();
      res.end();
    });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [LiveController],
  providers: [LiveBus, { provide: APP_INTERCEPTOR, useClass: LiveInterceptor }],
})
export class LiveModule {}

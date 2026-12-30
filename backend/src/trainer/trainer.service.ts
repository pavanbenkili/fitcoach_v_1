import { BadRequestException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { Repository } from 'typeorm';
import { ActivityLogService } from '../common/activity-log.service';
import { Profile, User, WorkoutSession } from '../db/entities';
import { PlansService } from '../plans/plans.service';
import { StoredTimer } from '../workouts/serialize';
import { WorkoutsService } from '../workouts/workouts.service';
import { TrainerActionDto } from './trainer.dto';

const CODE_MINUTES = 10;
const MAX_WRONG_CODES = 5;

type ActiveSession = NonNullable<Awaited<ReturnType<WorkoutsService['active']>>>;

@Injectable()
export class TrainerService {
  /** Wrong codes per trainer, so the 6 digits cannot be guessed by trying them all. */
  private readonly wrong = new Map<string, { count: number; until: number }>();

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Profile) private readonly profiles: Repository<Profile>,
    @InjectRepository(WorkoutSession) private readonly sessions: Repository<WorkoutSession>,
    private readonly workouts: WorkoutsService,
    private readonly plans: PlansService,
    private readonly activity: ActivityLogService,
  ) {}

  /* ---------- the user's side ---------- */

  async createCode(userId: string) {
    const user = await this.users.findOneByOrFail({ id: userId });
    if (user.isTrainer) throw new BadRequestException('A trainer cannot join another trainer');
    if (user.trainerId) throw new BadRequestException('You already have a trainer');
    let code: string;
    do code = String(randomInt(1_000_000)).padStart(6, '0');
    while (await this.users.existsBy({ linkCode: code }));
    const expiresAt = new Date(Date.now() + CODE_MINUTES * 60_000);
    await this.users.update(userId, { linkCode: code, linkCodeExpiresAt: expiresAt });
    return { code, expiresAt };
  }

  /** The user ends the link themselves, so nobody is ever stuck in view-only mode. */
  async leave(userId: string) {
    const user = await this.users.findOneByOrFail({ id: userId });
    if (user.trainerId) await this.unlink(user, userId, user.trainerId);
    return { ok: true };
  }

  /* ---------- the trainer's side ---------- */

  async link(trainerId: string, code: string) {
    const now = Date.now();
    const bad = this.wrong.get(trainerId);
    if (bad && bad.until > now && bad.count >= MAX_WRONG_CODES) {
      throw new HttpException('Too many wrong codes. Try again in 10 minutes.', 429);
    }
    const user = await this.users.findOneBy({ linkCode: code });
    const usable =
      user && user.id !== trainerId && user.isActive && !user.isTrainer && !user.trainerId &&
      user.linkCodeExpiresAt && user.linkCodeExpiresAt.getTime() > now;
    if (!usable) {
      this.wrong.set(trainerId, { count: bad && bad.until > now ? bad.count + 1 : 1, until: now + CODE_MINUTES * 60_000 });
      throw new BadRequestException('That code is wrong or has expired. Ask the user for a new one.');
    }
    this.wrong.delete(trainerId);
    await this.users.update(user.id, { trainerId, linkCode: null, linkCodeExpiresAt: null });
    await this.activity.write({ action: 'trainer_link', actorUserId: trainerId, targetUserId: user.id, detail: 'Joined trainer' });
    return this.summary(await this.users.findOneByOrFail({ id: user.id }));
  }

  async trainees(trainerId: string) {
    const rows = await this.users.find({ where: { trainerId, isActive: true }, order: { name: 'ASC' } });
    return Promise.all(rows.map((u) => this.summary(u)));
  }

  async remove(trainerId: string, traineeId: string) {
    await this.unlink(await this.mine(trainerId, traineeId), trainerId, trainerId);
    return { ok: true };
  }

  async act(trainerId: string, traineeId: string, dto: TrainerActionDto) {
    const trainee = await this.mine(trainerId, traineeId);
    if (dto.action === 'start') {
      if (!dto.planDayId) throw new BadRequestException('Pick a workout day');
      const started = await this.workouts.start(traineeId, dto.planDayId, dto.mode ?? 'auto');
      await this.sessions.update(started.id, { trainerRun: true });
      return this.summary(trainee);
    }

    const session = await this.workouts.active(traineeId);
    if (!session) throw new BadRequestException('No workout is running for this user');
    const timer = session.timer;
    // Any control from the trainer means they are now running this workout.
    if (dto.action !== 'discard') await this.sessions.update(session.id, { trainerRun: true });

    switch (dto.action) {
      case 'startSet': {
        const hit = find(session, dto.setId) ?? next(session);
        if (!hit || hit.set.completed || session.mode !== 'auto') break;
        const reps = hit.set.targetReps;
        const e = hit.ex.exercise;
        const durationSec =
          e.type === 'steady_cardio' ? Math.max(60, reps)
          : e.metric === 'time' ? Math.max(20, reps)
          : Math.min(120, Math.max(45, reps * 4 + (e.compound ? 25 : 15)));
        await this.saveTimer(session.id, { kind: 'work', setId: hit.set.id, durationSec, elapsed: 0, paused: false, at: Date.now() });
        break;
      }
      case 'doneSet': {
        const hit = find(session, dto.setId) ?? next(session);
        if (!hit || hit.set.completed) break;
        const weighted = hit.ex.exercise.weighted && dto.actualWeightKg !== undefined;
        await this.workouts.updateSet(traineeId, session.id, hit.set.id, {
          actualReps: dto.actualReps ?? hit.set.actualReps ?? hit.set.targetReps,
          completed: true,
          ...(weighted ? { actualWeightKg: dto.actualWeightKg } : {}),
        });
        const rest = session.mode !== 'auto' || hit.ex.exercise.type === 'interval_cardio' ? 0 : hit.ex.restSeconds;
        const more = all(session).some((x) => !x.set.completed && x.set.id !== hit.set.id);
        await this.saveTimer(
          session.id,
          rest > 0 && more ? { kind: 'rest', setId: hit.set.id, durationSec: rest, elapsed: 0, paused: false, at: Date.now() } : null,
        );
        break;
      }
      case 'pause':
      case 'resume': {
        const paused = dto.action === 'pause';
        if (timer && timer.paused !== paused) await this.saveTimer(session.id, { ...timer, paused, at: Date.now() });
        break;
      }
      case 'skipRest':
        if (timer?.kind === 'rest') await this.saveTimer(session.id, null);
        break;
      case 'finish':
        await this.workouts.finish(traineeId, session.id);
        break;
      case 'discard':
        await this.workouts.discard(traineeId, session.id);
        break;
    }
    return this.summary(trainee);
  }

  /* ---------- helpers ---------- */

  private async mine(trainerId: string, traineeId: string) {
    const user = await this.users.findOneBy({ id: traineeId, trainerId });
    if (!user) throw new NotFoundException('This user is not training under you');
    return user;
  }

  private async unlink(user: User, actorId: string, trainerId: string) {
    await this.users.update(user.id, { trainerId: null });
    await this.sessions.update({ userId: user.id, status: 'in_progress' }, { timer: '', trainerRun: false });
    await this.activity.write({
      action: 'trainer_unlink',
      actorUserId: actorId,
      targetUserId: actorId === user.id ? trainerId : user.id,
      detail: 'Trainer link ended',
    });
  }

  private async saveTimer(sessionId: string, timer: StoredTimer | null) {
    await this.sessions.update(sessionId, { timer: timer ? JSON.stringify(timer) : '' });
  }

  private async summary(u: User) {
    const plan = await this.plans.getActive(u.id);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      hasProfile: !!(await this.profiles.findOneBy({ userId: u.id })),
      days: (plan?.days ?? []).map((d) => ({ id: d.id, name: d.name, weekday: d.weekday })),
      session: await this.workouts.active(u.id),
    };
  }
}

const all = (s: ActiveSession) => s.exercises.flatMap((ex: any) => ex.sets.map((set: any) => ({ ex, set })));
/** The next set after the one done last, so jumping to another exercise stays there. */
const next = (s: ActiveSession) => {
  const sets = all(s);
  let last = -1;
  let when = 0;
  sets.forEach((x, i) => {
    const t = x.set.completedAt ? new Date(x.set.completedAt).getTime() : 0;
    if (t > when) [last, when] = [i, t];
  });
  return [...sets.slice(last + 1), ...sets.slice(0, last + 1)].find((x) => !x.set.completed);
};
const find = (s: ActiveSession, setId?: string) => (setId ? all(s).find((x) => x.set.id === setId) : undefined);


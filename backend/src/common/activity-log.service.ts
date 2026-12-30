import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityLog } from '../db/entities';

export type ActivityAction =
  | 'login'
  | 'logout'
  | 'register'
  | 'password_change'
  | 'password_reset'
  | 'user_activate'
  | 'user_deactivate'
  | 'make_admin'
  | 'revoke_admin'
  | 'make_trainer'
  | 'revoke_trainer'
  | 'trainer_link'
  | 'trainer_unlink';

@Injectable()
export class ActivityLogService {
  constructor(@InjectRepository(ActivityLog) private readonly logs: Repository<ActivityLog>) {}

  async write(input: {
    action: ActivityAction;
    actorUserId?: string | null;
    targetUserId?: string | null;
    detail?: string;
  }) {
    const row = this.logs.create({
      action: input.action,
      actorUserId: input.actorUserId ?? null,
      targetUserId: input.targetUserId ?? null,
      detail: input.detail ?? '',
    });
    return this.logs.save(row);
  }

  async list(opts: { limit?: number; actorUserId?: string; targetUserId?: string } = {}) {
    const take = Math.min(Math.max(opts.limit ?? 100, 1), 500);
    const where: Record<string, string> = {};
    if (opts.actorUserId) where.actorUserId = opts.actorUserId;
    if (opts.targetUserId) where.targetUserId = opts.targetUserId;
    return this.logs.find({
      where: Object.keys(where).length ? where : undefined,
      order: { createdAt: 'DESC' },
      take,
    });
  }
}

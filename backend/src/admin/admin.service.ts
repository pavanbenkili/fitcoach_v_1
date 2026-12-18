import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthService } from '../auth/auth.service';
import { ActivityLogService } from '../common/activity-log.service';
import { User } from '../db/entities';
import { UpdateUserFlagsDto } from './admin.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly activity: ActivityLogService,
    private readonly auth: AuthService,
  ) {}

  async listUsers() {
    const rows = await this.users.find({ order: { createdAt: 'ASC' } });
    return rows.map((u) => ({
      ...this.auth.publicUser(u),
      createdAt: u.createdAt,
    }));
  }

  async updateUser(actorId: string, targetId: string, dto: UpdateUserFlagsDto) {
    if (dto.isActive === undefined && dto.isAdmin === undefined) {
      throw new BadRequestException('Provide isActive and/or isAdmin');
    }
    const target = await this.users.findOneBy({ id: targetId });
    if (!target) throw new NotFoundException('User not found');

    if (dto.isAdmin === false && target.isAdmin) {
      const adminCount = await this.users.count({ where: { isAdmin: true } });
      if (adminCount <= 1) {
        throw new BadRequestException('Cannot remove the last admin');
      }
    }

    if (dto.isActive === false && target.isAdmin && target.isActive) {
      const all = await this.users.find();
      const activeAdmins = all.filter((u) => u.isAdmin && u.isActive).length;
      if (activeAdmins <= 1) {
        throw new BadRequestException('Cannot deactivate the last active admin');
      }
    }

    if (dto.isActive !== undefined && dto.isActive !== target.isActive) {
      target.isActive = dto.isActive;
      await this.activity.write({
        action: dto.isActive ? 'user_activate' : 'user_deactivate',
        actorUserId: actorId,
        targetUserId: target.id,
        detail: dto.isActive ? 'User activated' : 'User deactivated',
      });
    }

    if (dto.isAdmin !== undefined && dto.isAdmin !== target.isAdmin) {
      target.isAdmin = dto.isAdmin;
      await this.activity.write({
        action: dto.isAdmin ? 'make_admin' : 'revoke_admin',
        actorUserId: actorId,
        targetUserId: target.id,
        detail: dto.isAdmin ? 'Granted admin' : 'Revoked admin',
      });
    }

    await this.users.save(target);
    return {
      ...this.auth.publicUser(target),
      createdAt: target.createdAt,
    };
  }

  async resetPassword(actorId: string, targetId: string) {
    const target = await this.users.findOneBy({ id: targetId });
    if (!target) throw new NotFoundException('User not found');
    const temporaryPassword = await this.auth.setRandomPassword(target, actorId);
    return {
      userId: target.id,
      email: target.email,
      temporaryPassword,
      message: 'Share this temporary password with the user. It is shown only once.',
    };
  }

  listLogs(query: { limit?: number; actorUserId?: string; targetUserId?: string }) {
    return this.activity.list(query);
  }
}

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { ActivityLogService } from '../common/activity-log.service';
import { User } from '../db/entities';
import { ChangePasswordDto, LoginDto, RegisterDto } from './auth.dto';

function randomPassword(length = 12): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
    private readonly activity: ActivityLogService,
  ) {}

  /** Existing DBs: if nobody is admin yet, promote the oldest user. */
  async onModuleInit() {
    const total = await this.users.count();
    if (!total) return;
    const admins = await this.users.count({ where: { isAdmin: true } });
    if (admins > 0) return;
    const oldest = await this.users.find({ order: { createdAt: 'ASC' }, take: 1 });
    if (!oldest[0]) return;
    oldest[0].isAdmin = true;
    oldest[0].isActive = true;
    await this.users.save(oldest[0]);
    await this.activity.write({
      action: 'make_admin',
      actorUserId: null,
      targetUserId: oldest[0].id,
      detail: 'Bootstrapped first existing user as admin',
    });
  }

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    if (await this.users.existsBy({ email })) {
      throw new ConflictException('An account with this email already exists');
    }

    const isFirstUser = (await this.users.count()) === 0;
    const user = await this.users.save(
      this.users.create({
        email,
        name: dto.name.trim(),
        passwordHash: await hash(dto.password, 10),
        isAdmin: isFirstUser,
        // First user becomes active admin; everyone else waits for an admin to activate.
        isActive: isFirstUser,
      }),
    );

    await this.activity.write({
      action: 'register',
      actorUserId: user.id,
      targetUserId: user.id,
      detail: isFirstUser
        ? 'First user registered as admin (active)'
        : 'Registered; waiting for admin activation',
    });

    // Only the first admin can sign in immediately; others wait for activation.
    if (isFirstUser) {
      const issued = await this.issue(user);
      return {
        ...issued,
        pendingApproval: false,
        message: 'You are the first user and have been made admin. You can sign in now.',
      };
    }

    return {
      token: null,
      user: this.publicUser(user),
      pendingApproval: true,
      message:
        'Account created. An admin must activate your account before you can sign in.',
    };
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOneBy({ email: dto.email.toLowerCase().trim() });
    if (!user || !(await compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Wrong email or password');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Your account is not active yet. Ask an admin to activate it.');
    }
    await this.activity.write({
      action: 'login',
      actorUserId: user.id,
      targetUserId: user.id,
      detail: 'Signed in',
    });
    return this.issue(user);
  }

  async logout(userId: string) {
    await this.activity.write({
      action: 'logout',
      actorUserId: userId,
      targetUserId: userId,
      detail: 'Signed out',
    });
    return { ok: true };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.users.findOneByOrFail({ id: userId });
    if (!(await compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is wrong');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new ConflictException('New password must be different');
    }
    user.passwordHash = await hash(dto.newPassword, 10);
    await this.users.save(user);
    await this.activity.write({
      action: 'password_change',
      actorUserId: userId,
      targetUserId: userId,
      detail: 'Password changed by user',
    });
    return { ok: true };
  }

  /** Used by admin reset — returns the new temporary password once. */
  async setRandomPassword(target: User, actorId: string) {
    const temporaryPassword = randomPassword(12);
    target.passwordHash = await hash(temporaryPassword, 10);
    await this.users.save(target);
    await this.activity.write({
      action: 'password_reset',
      actorUserId: actorId,
      targetUserId: target.id,
      detail: 'Admin reset password',
    });
    return temporaryPassword;
  }

  publicUser(user: User) {
    const raw = (user.theme || 'light').trim();
    let mode: 'light' | 'dark' = 'light';
    let palette = 'lagoon';
    let font = 'sport';
    if (raw === 'dark' || raw === 'light') {
      mode = raw;
    } else if (raw.includes(':')) {
      const [m, p, f] = raw.split(':');
      mode = m === 'dark' ? 'dark' : 'light';
      if (p) palette = p;
      if (f) font = f;
    }
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      theme: `${mode}:${palette}:${font}`,
      palette,
      font,
      isAdmin: !!user.isAdmin,
      isActive: !!user.isActive,
      isTrainer: !!user.isTrainer,
      trainerId: user.trainerId ?? null,
    };
  }

  private async issue(user: User) {
    const token = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      isAdmin: !!user.isAdmin,
    });
    return {
      token,
      user: this.publicUser(user),
    };
  }
}

import { Body, CanActivate, Controller, Delete, ExecutionContext, ForbiddenException, Get, Injectable, Param, Post, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthGuard, CurrentUser, type AuthUser } from '../common/auth.guard';
import { User } from '../db/entities';
import { LinkTraineeDto, TrainerActionDto } from './trainer.dto';
import { TrainerService } from './trainer.service';

@Injectable()
export class TrainerGuard implements CanActivate {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async canActivate(ctx: ExecutionContext) {
    const { user } = ctx.switchToHttp().getRequest();
    if (!(await this.users.existsBy({ id: user.id, isTrainer: true }))) {
      throw new ForbiddenException('Trainer access required');
    }
    return true;
  }
}

/** For the signed-in user: join or leave a trainer. */
@Controller('me/trainer')
@UseGuards(AuthGuard)
export class MyTrainerController {
  constructor(private readonly svc: TrainerService) {}

  @Post('code')
  code(@CurrentUser() user: AuthUser) {
    return this.svc.createCode(user.id);
  }

  @Delete()
  leave(@CurrentUser() user: AuthUser) {
    return this.svc.leave(user.id);
  }
}

@Controller('trainer/trainees')
@UseGuards(AuthGuard, TrainerGuard)
export class TrainerController {
  constructor(private readonly svc: TrainerService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.svc.trainees(user.id);
  }

  @Post()
  link(@CurrentUser() user: AuthUser, @Body() dto: LinkTraineeDto) {
    return this.svc.link(user.id, dto.code);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.remove(user.id, id);
  }

  @Post(':id/action')
  act(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: TrainerActionDto) {
    return this.svc.act(user.id, id, dto);
  }
}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ActivityLogService } from '../common/activity-log.service';
import { PlansModule } from '../plans/plans.module';
import { WorkoutsModule } from '../workouts/workouts.module';
import { MyTrainerController, TrainerController, TrainerGuard } from './trainer.controller';
import { TrainerService } from './trainer.service';

@Module({
  imports: [AuthModule, PlansModule, WorkoutsModule],
  controllers: [MyTrainerController, TrainerController],
  providers: [TrainerService, TrainerGuard, ActivityLogService],
})
export class TrainerModule {}

import { Controller, Get, Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module';
import { AgentModule } from './agent/agent.module';
import { LiveModule } from './common/live';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './db/database.module';
import { ExercisesModule } from './exercises/exercises.module';
import { PlansModule } from './plans/plans.module';
import { ProfileModule } from './profile/profile.module';
import { ProgressModule } from './progress/progress.module';
import { TrainerModule } from './trainer/trainer.module';
import { WorkoutsModule } from './workouts/workouts.module';

@Controller()
class HealthController {
  @Get('health')
  health() {
    return { ok: true };
  }
}

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    AdminModule,
    ProfileModule,
    ExercisesModule,
    PlansModule,
    WorkoutsModule,
    ProgressModule,
    AgentModule,
    TrainerModule,
    LiveModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}


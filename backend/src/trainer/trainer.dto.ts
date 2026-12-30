import { IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export class LinkTraineeDto {
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' })
  code: string;
}

export const TRAINER_ACTIONS = ['start', 'take', 'startSet', 'doneSet', 'pause', 'resume', 'skipRest', 'finish', 'discard'] as const;

export class TrainerActionDto {
  @IsIn(TRAINER_ACTIONS)
  action: (typeof TRAINER_ACTIONS)[number];

  /** For "start". */
  @IsOptional() @IsString()
  planDayId?: string;

  /** For "start": 'auto' runs work and rest timers, 'normal' only counts total time. */
  @IsOptional() @IsIn(['auto', 'normal'])
  mode?: 'auto' | 'normal';

  /** For "startSet" and "doneSet": the set shown on the trainer's screen, so a double tap is harmless. */
  @IsOptional() @IsString()
  setId?: string;

  /** Reps, or seconds for time based exercises. */
  @IsOptional() @IsInt() @Min(1) @Max(7200)
  actualReps?: number;

  @IsOptional() @IsNumber() @Min(0) @Max(1000)
  actualWeightKg?: number | null;
}
